//! O motor do Optmize: recebe um encaixe pronto e entrega o PDF ou o arquivo da impressora.
//!
//! Abrir as artes, converter cor, separar as tintas, gerar branco e verniz, meio-tom e gravação são do
//! TheoryRip. Aqui fica só a ligação: pôr cada peça onde o encaixe do Optmize mandou.
//!
//!   optmize-motor catalogo [pasta...]   modos de saída e perfis ICC encontrados, em JSON
//!   optmize-motor perfil <arquivo>      confere um perfil ICC
//!   optmize-motor rodar <pedido.json>   faz o trabalho; uma linha de JSON por andamento
//!
//! Quem chama segura a entrada padrão aberta: quando ela fecha, o motor para. Assim ele nunca fica
//! rodando sozinho depois que o programa saiu.

mod arte;
mod perfis;

use anyhow::{bail, Context, Result};
use arte::Artes;
use kurbo::{Affine, BezPath};
use serde::Deserialize;
use serde_json::json;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use trip_color::Intent;
use trip_core::{geom, Cap, Color, Document, Join, Object, Page, Paint, Shape, Stroke};
use trip_render::{AssetStore, FontBook, Renderer};
use trip_rip::{Channel, DriverKind, Preset, Progress, Spot, SpotMode, Stage};

/// O Flexi e os RIPs de tecido trabalham com artes grandes; o resto é relido do disco quando precisa.
const CACHE: usize = 2 << 30;
/// A letra maiúscula da fonte da sigla, em relação ao corpo (a mesma conta de siglaDoPedido.js).
const MAIUSCULA: f64 = 0.688;
/// Contorno branco da sigla, em mm.
const CONTORNO: f64 = 0.3;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Pedido {
    saida: Saida,
    destino: PathBuf,
    nome: String,
    /// Pasta de trabalho, reaproveitada entre exportações do mesmo encaixe.
    loja: PathBuf,
    /// Em mm, como todas as medidas daqui.
    largura: f64,
    artes: Vec<arte::Arquivo>,
    /// Uma por página do PDF; a impressora recebe uma folha por arquivo.
    folhas: Vec<Folha>,
    fonte: Option<PathBuf>,
    /// Resolução máxima das imagens no PDF; zero não reduz.
    #[serde(default)]
    dpi: f64,
    #[serde(default)]
    modo: String,
    icc: Option<PathBuf>,
    #[serde(default)]
    ajustes: Ajustes,
}

/// O que o padrão de trabalho da pessoa muda no modo; o que falta segue o de fábrica.
#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
struct Ajustes {
    intent: Option<Intent>,
    total_limit: Option<f32>,
    limits: Option<[f32; 4]>,
    white: Option<Cobertura>,
    varnish: Option<Cobertura>,
    mirror: Option<bool>,
    /// C, M, Y, K, branco e verniz; a vazia segue a da máquina.
    curves: Vec<Vec<[f32; 2]>>,
}

#[derive(Deserialize)]
struct Cobertura {
    mode: SpotMode,
    level: f32,
    choke: f64,
}

impl Cobertura {
    fn em(&self, s: Spot) -> Spot {
        Spot { mode: self.mode, level: self.level, choke: self.choke, ..s }
    }
}

#[derive(Deserialize, PartialEq, Clone, Copy)]
#[serde(rename_all = "lowercase")]
enum Saida {
    Pdf,
    Rip,
}

#[derive(Deserialize)]
struct Folha {
    comprimento: f64,
    pecas: Vec<Peca>,
    #[serde(default)]
    siglas: Vec<Sigla>,
}

#[derive(Deserialize)]
struct Peca {
    chave: String,
    /// Graus no sentido do relógio.
    giro: u32,
    /// A caixa no rolo, já girada.
    x: f64,
    y: f64,
    w: f64,
    h: f64,
    borda: Option<Borda>,
}

#[derive(Deserialize)]
struct Borda {
    mm: f64,
    cor: [u8; 3],
    /// Caminhos fechados na caixa da peça de pé, de 0 a 1.
    voltas: Vec<Vec<f64>>,
}

#[derive(Deserialize)]
struct Sigla {
    texto: String,
    x: f64,
    y: f64,
    altura: f64,
}

/// Leva o retângulo de pé `aw` × `ah` à caixa da peça, girando no sentido do relógio.
fn posicao(giro: u32, (aw, ah): (f64, f64), [x, y, w, h]: [f64; 4]) -> Affine {
    Affine::new(match giro {
        90 => [0.0, h / aw, -w / ah, 0.0, x + w, y],
        180 => [-w / aw, 0.0, 0.0, -h / ah, x + w, y + h],
        270 => [0.0, -h / aw, w / ah, 0.0, x, y + h],
        _ => [w / aw, 0.0, 0.0, h / ah, x, y],
    })
}

fn cor([r, g, b]: [u8; 3]) -> Color {
    Color::Rgb { r, g, b }
}

fn anel(b: &Borda, giro: u32, caixa: [f64; 4]) -> Object {
    let mut p = BezPath::new();
    for v in b.voltas.iter().filter(|v| v.len() >= 6) {
        for (i, c) in v.chunks_exact(2).enumerate() {
            let c = (c[0].clamp(0.0, 1.0), c[1].clamp(0.0, 1.0));
            if i == 0 { p.move_to(c) } else { p.line_to(c) }
        }
        p.close_path();
    }
    let p = posicao(giro, (1.0, 1.0), caixa) * p;
    Object::new(Shape::Path { d: geom::path_to_svg(&p), even_odd: true }).with_fill(cor(b.cor))
}

/// A sigla do pedido: letra preta com contorno branco por baixo, para o contorno não comer a letra.
fn sigla(s: &Sigla, fonte: &[u8]) -> Result<[Object; 2]> {
    struct Caneta(BezPath);
    impl rustybuzz::ttf_parser::OutlineBuilder for Caneta {
        fn move_to(&mut self, x: f32, y: f32) {
            self.0.move_to((x as f64, y as f64));
        }
        fn line_to(&mut self, x: f32, y: f32) {
            self.0.line_to((x as f64, y as f64));
        }
        fn quad_to(&mut self, a: f32, b: f32, x: f32, y: f32) {
            self.0.quad_to((a as f64, b as f64), (x as f64, y as f64));
        }
        fn curve_to(&mut self, a: f32, b: f32, c: f32, d: f32, x: f32, y: f32) {
            self.0.curve_to((a as f64, b as f64), (c as f64, d as f64), (x as f64, y as f64));
        }
        fn close(&mut self) {
            self.0.close_path();
        }
    }
    let f = rustybuzz::ttf_parser::Face::parse(fonte, 0).context("a fonte da sigla está com defeito")?;
    let k = s.altura / MAIUSCULA / f.units_per_em() as f64;
    let (mut x, mut tudo) = (s.x, BezPath::new());
    for c in s.texto.chars() {
        let g = f.glyph_index(c).with_context(|| format!("a fonte da sigla não tem a letra \"{c}\""))?;
        let mut p = Caneta(BezPath::new());
        f.outline_glyph(g, &mut p);
        tudo.extend((Affine::new([k, 0.0, 0.0, -k, x, s.y + s.altura]) * p.0).elements().iter().copied());
        x += f.glyph_hor_advance(g).unwrap_or(0) as f64 * k;
    }
    let forma = Object::new(Shape::Path { d: geom::path_to_svg(&tudo), even_odd: false });
    let mut fora = forma.clone();
    fora.stroke = Some(Stroke { paint: Paint::solid(Color::WHITE), width: 2.0 * CONTORNO, cap: Cap::Round, join: Join::Round, dash: vec![] });
    Ok([fora, forma.with_fill(Color::BLACK)])
}

fn dizer(v: serde_json::Value) {
    let mut o = std::io::stdout().lock();
    let _ = writeln!(o, "{v}").and_then(|_| o.flush());
}

/// O modo pedido, com o perfil de cor da pessoa.
fn modo(p: &Pedido) -> Result<Preset> {
    let mut m = Preset::builtin().into_iter().find(|m| m.id == p.modo).with_context(|| format!("o modo \"{}\" não existe", p.modo))?;
    m.icc = p.icc.clone();
    let a = &p.ajustes;
    m.intent = a.intent.unwrap_or(m.intent);
    m.total_limit = a.total_limit.unwrap_or(m.total_limit);
    m.limits = a.limits.unwrap_or(m.limits);
    m.mirror = a.mirror.unwrap_or(m.mirror);
    m.white = a.white.as_ref().map_or(m.white, |s| s.em(m.white));
    m.varnish = a.varnish.as_ref().map_or(m.varnish, |s| s.em(m.varnish));
    if a.curves.len() > 6 || a.curves.iter().flatten().flatten().any(|v| !(0.0..=1.0).contains(v)) {
        bail!("a linearização do padrão de trabalho está com defeito");
    }
    for (i, c) in a.curves.iter().enumerate().filter(|(_, c)| !c.is_empty()) {
        m.curves.resize(m.curves.len().max(i + 1), vec![]);
        m.curves[i] = c.clone();
    }
    Ok(m)
}

fn abrir<'a>(p: &'a Pedido, artes: &mut Artes) -> Result<HashMap<&'a str, arte::Pronta>> {
    let mut maior: HashMap<&str, f64> = HashMap::new();
    for c in p.folhas.iter().flat_map(|f| &f.pecas) {
        if [c.x, c.y, c.w, c.h].iter().any(|v| !v.is_finite()) || c.w <= 0.0 || c.h <= 0.0 {
            bail!("a peça {} está sem medida", c.chave);
        }
        let lado = maior.entry(&c.chave).or_default();
        *lado = lado.max(c.w).max(c.h);
    }
    let mut prontas = HashMap::new();
    for a in p.artes.iter().filter(|a| maior.contains_key(a.chave.as_str())) {
        dizer(json!({ "fase": "preparando", "feitas": prontas.len(), "total": maior.len() }));
        let pronta = match p.saida {
            Saida::Rip => artes.para_rip(a),
            Saida::Pdf => artes.para_pdf(a, maior[a.chave.as_str()], p.dpi),
        };
        prontas.insert(a.chave.as_str(), pronta.with_context(|| format!("não consegui abrir a arte {}", a.chave))?);
    }
    Ok(prontas)
}

fn montar(p: &Pedido, f: &Folha, prontas: &HashMap<&str, arte::Pronta>) -> Result<Page> {
    let mut folha = Document::new(p.nome.clone(), p.largura, f.comprimento).pages.remove(0);
    folha.background = None;
    let mut id = 1;
    let mut por = |mut o: Object| {
        o.id = id;
        id += 1;
        folha.layers[0].objects.push(Arc::new(o));
    };
    for c in &f.pecas {
        let a = prontas.get(c.chave.as_str()).with_context(|| format!("falta a arte {}", c.chave))?;
        let mut caixa = [c.x, c.y, c.w, c.h];
        if let Some(b) = c.borda.as_ref().filter(|b| b.mm > 0.0 && b.mm * 2.0 < c.w.min(c.h)) {
            por(anel(b, c.giro, caixa));
            caixa = [c.x + b.mm, c.y + b.mm, c.w - 2.0 * b.mm, c.h - 2.0 * b.mm];
        }
        let mut o = Object::new(Shape::Group { children: a.objetos.clone(), clip: None });
        o.m = posicao(c.giro, (a.w, a.h), caixa).into();
        por(o);
    }
    if !f.siglas.is_empty() {
        let fonte = p.fonte.as_ref().context("falta a fonte da sigla")?;
        let fonte = std::fs::read(fonte).with_context(|| format!("a fonte da sigla não foi encontrada ({})", fonte.display()))?;
        for s in &f.siglas {
            sigla(s, &fonte)?.into_iter().for_each(&mut por);
        }
    }
    Ok(folha)
}

fn rodar(pedido: &Path) -> Result<serde_json::Value> {
    let p: Pedido = serde_json::from_slice(&std::fs::read(pedido).context("o pedido não foi encontrado")?).context("pedido inválido")?;
    if p.folhas.is_empty() || p.folhas.iter().any(|f| f.pecas.is_empty() || f.comprimento.is_nan() || f.comprimento <= 0.0) || p.largura.is_nan() || p.largura <= 0.0 {
        bail!("o encaixe está vazio");
    }
    if p.saida == Saida::Rip && p.folhas.len() > 1 {
        bail!("a impressora recebe uma folha por arquivo");
    }
    // Um modo ou um perfil ruim aparece antes de abrir as artes.
    let modo = if p.saida == Saida::Rip { Some(modo(&p)?) } else { None };
    if let Some(m) = &modo {
        m.check()?;
        trip_rip::separate::Separation::new(m).map(|_| ())?;
    }
    let r = Renderer::new(Arc::new(AssetStore::new(&p.loja, CACHE)?), Arc::new(FontBook::system()));
    let mut artes = Artes::new(r.clone());
    let prontas = abrir(&p, &mut artes)?;
    let mut folhas = p.folhas.iter().map(|f| montar(&p, f, &prontas)).collect::<Result<Vec<_>>>()?;
    let mut avisos = vec![];

    let Some(m) = modo else {
        dizer(json!({ "fase": "montando" }));
        let mut d = Document::new(p.nome.clone(), 1.0, 1.0);
        folhas.iter_mut().zip(1..).for_each(|(f, n)| f.id = n);
        d.pages = folhas;
        let o = trip_io::pdf_out::export(&d, &[], None, &r)?;
        trip_io::write_atomic(&p.destino, &o.bytes)?;
        avisos.extend(o.warnings);
        return Ok(json!({ "arquivos": [p.destino], "avisos": avisos }));
    };

    let folha = folhas.remove(0);
    if m.driver == DriverKind::Prt && p.largura > m.media_width {
        avisos.push(format!("o encaixe tem {:.1} cm de largura e esta máquina imprime até {:.1} cm", p.largura / 10.0, m.media_width / 10.0).replace('.', ","));
    }
    let pontos = (p.largura / 25.4 * m.xdpi as f64) * (folha.h / 25.4 * m.ydpi as f64);
    if m.driver == DriverKind::Tiff && pontos * m.channels.len() as f64 > 3.8e9 {
        avisos.push("arquivo grande demais para o TIFF comum: saiu em BigTIFF, que programas antigos não abrem. Usar bancadas menores resolve".into());
    }
    let mut antes = -1;
    let rel = trip_rip::run(&r, &folha, &m, &[], &p.destino, &mut |a: Progress| {
        let agora = (a.done * 500.0) as i32 + if a.stage == Stage::Processing { 1000 } else { 0 };
        if agora != antes {
            antes = agora;
            dizer(json!({ "fase": if a.stage == Stage::Processing { "ripando" } else { "preparando" }, "parte": a.done }));
        }
        true
    })?;
    avisos.extend(rel.warnings);
    let tinta: Vec<_> = rel.coverage.iter().filter(|c| c.0 != Channel::Empty).map(|(c, v)| json!([c.letter(), v])).collect();
    Ok(json!({
        "arquivos": rel.files, "avisos": avisos, "pontos": [rel.width_px, rel.height_px],
        "tinta": tinta, "gerenciada": rel.color_managed, "segundos": rel.seconds,
    }))
}

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let feito = match a.iter().map(String::as_str).collect::<Vec<_>>()[..] {
        ["catalogo", ref pastas @ ..] => Ok(perfis::catalogo(pastas)),
        ["perfil", f] => perfis::conferir(Path::new(f)),
        ["rodar", f] => {
            std::thread::spawn(|| {
                let mut b = [0; 64];
                while matches!(std::io::stdin().read(&mut b), Ok(n) if n > 0) {}
                std::process::exit(3);
            });
            rodar(Path::new(f))
        }
        _ => Err(anyhow::anyhow!("uso: optmize-motor catalogo | perfil <arquivo> | rodar <pedido.json>")),
    };
    match feito {
        Ok(v) => dizer(json!({ "fim": v })),
        Err(e) => {
            dizer(json!({ "erro": format!("{e:#}") }));
            std::process::exit(1);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn o_canto_de_cima_da_arte_roda_com_o_relogio() {
        let em = |g| posicao(g, (20.0, 10.0), [100.0, 200.0, 30.0, 40.0]) * kurbo::Point::ORIGIN;
        assert_eq!([0, 90, 180, 270].map(em).map(|p| (p.x, p.y)), [(100.0, 200.0), (130.0, 200.0), (130.0, 240.0), (100.0, 240.0)]);
        // E a ponta oposta cai sempre no canto oposto da caixa.
        let fim = |g| posicao(g, (20.0, 10.0), [100.0, 200.0, 30.0, 40.0]) * kurbo::Point::new(20.0, 10.0);
        assert_eq!([0, 90, 180, 270].map(fim).map(|p| (p.x, p.y)), [(130.0, 240.0), (100.0, 240.0), (100.0, 200.0), (130.0, 200.0)]);
    }
}

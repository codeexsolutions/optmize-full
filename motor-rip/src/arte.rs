//! As artes, do jeito que cada saída precisa delas.

use anyhow::{bail, Context, Result};
use image::{codecs::png, imageops, ImageEncoder, RgbaImage};
use serde::Deserialize;
use std::path::PathBuf;
use std::sync::Arc;
use trip_core::{Document, Ink, Object, Shape};
use trip_render::{paint::straight, Renderer};

/// Passar até isto do limite não compensa mexer na imagem.
const FOLGA: f64 = 1.1;

#[derive(Deserialize)]
pub struct Arquivo {
    pub chave: String,
    pub arquivo: PathBuf,
    /// Imagem só com a transparência que sobrou da remoção de fundo.
    pub recorte: Option<PathBuf>,
}

#[derive(Clone)]
pub struct Pronta {
    pub w: f64,
    pub h: f64,
    pub objetos: Vec<Arc<Object>>,
}

pub struct Artes {
    r: Renderer,
}

impl Artes {
    pub fn new(r: Renderer) -> Artes {
        Artes { r }
    }

    fn ler(a: &Arquivo) -> Result<Vec<u8>> {
        std::fs::read(&a.arquivo).context("o arquivo da arte não está mais na pasta de trabalho")
    }

    /// A arte como o motor a importa: com as tintas especiais dela e o PDF ainda em vetor.
    fn importar(&self, bytes: Vec<u8>) -> Result<Pronta> {
        let mut i = trip_io::import("arte", bytes, &self.r.assets, &self.r.fonts)?;
        if i.pages.is_empty() {
            bail!("o arquivo não tem páginas");
        }
        let p = i.pages.remove(0);
        Ok(Pronta { w: p.w, h: p.h, objetos: p.objects.into_iter().map(Arc::new).collect() })
    }

    pub fn para_rip(&mut self, a: &Arquivo) -> Result<Pronta> {
        let bytes = Self::ler(a)?;
        let Some(m) = &a.recorte else { return self.importar(bytes) };
        let m = std::fs::read(m)?;
        self.lembrar(&[&bytes, &m, b"rip"], |s| {
            let px = s.pixels(&bytes, Some(&m))?;
            s.r.assets.add(png(&px)?).map(|i| i.hash)
        })
    }

    /// Cada imagem vira um PDF de uma página, comprimido: assim a folha pode ter centenas de artes e a memória
    /// guarda uma aberta por vez.
    pub fn para_pdf(&mut self, a: &Arquivo, lado_mm: f64, dpi: f64) -> Result<Pronta> {
        let bytes = Self::ler(a)?;
        if a.recorte.is_none() {
            if let Some(limpo) = jpeg_limpo(&bytes) {
                let i = self.r.assets.add(limpo.clone())?;
                if dpi <= 0.0 || i.px[0].max(i.px[1]) as f64 <= lado_mm / 25.4 * dpi * FOLGA {
                    return self.importar(limpo);
                }
            }
            let p = self.importar(bytes.clone())?;
            // Vetor segue vetor, e o arquivo que traz branco ou verniz mantém as tintas dele.
            if !matches!(&p.objetos[..], [o] if matches!(o.shape, Shape::Image { .. }) && o.ink == Ink::Process) {
                return Ok(p);
            }
        }
        let mask = a.recorte.as_ref().map(std::fs::read).transpose()?;
        let lado = if dpi > 0.0 { (lado_mm / 25.4 * dpi).ceil() } else { 0.0 };
        self.lembrar(&[&bytes, mask.as_deref().unwrap_or_default(), b"pdf", &lado.to_le_bytes()], |s| {
            let mut px = s.pixels(&bytes, mask.as_deref())?;
            let k = lado / px.width().max(px.height()) as f64;
            if lado > 0.0 && k * FOLGA < 1.0 {
                px = reduzir(px, k);
            }
            let (w, h) = (px.width() as f64 / 10.0, px.height() as f64 / 10.0);
            let i = s.r.assets.add(png(&px)?)?;
            drop(px);
            let mut d = Document::new("", w, h);
            d.pages[0].background = None;
            d.pages[0].layers[0].objects.push(Arc::new(Object::new(Shape::Image { asset: i.hash, px: i.px, w, h })));
            let o = trip_io::pdf_out::export(&d, &[], None, &s.r)?;
            Ok(s.r.assets.add(o.bytes)?.hash)
        })
    }

    /// Faz uma vez e guarda na pasta de trabalho: a próxima exportação do mesmo encaixe só lê.
    fn lembrar(&mut self, chave: &[&[u8]], fazer: impl FnOnce(&Self) -> Result<String>) -> Result<Pronta> {
        let mut k = blake3::Hasher::new();
        chave.iter().for_each(|c| {
            k.update(&(c.len() as u64).to_le_bytes()).update(c);
        });
        let nota = self.r.assets.dir().join(format!("pronta-{}", k.finalize().to_hex()));
        let hash = match std::fs::read_to_string(&nota) {
            Ok(h) if self.r.assets.contains(&h) => h,
            _ => {
                let h = fazer(self)?;
                self.r.assets.clear_cache();
                trip_io::write_atomic(&nota, h.as_bytes())?;
                h
            }
        };
        self.importar(self.r.assets.bytes(&hash)?)
    }

    /// A arte aberta em sRGB, já com a transparência do recorte.
    fn pixels(&self, bytes: &[u8], recorte: Option<&[u8]>) -> Result<RgbaImage> {
        let i = self.r.assets.add(bytes.to_vec())?;
        let px = (*self.r.assets.image(&i.hash)?.level(0).1).clone();
        self.r.assets.clear_cache();
        let (w, h) = (px.width(), px.height());
        let mut px = RgbaImage::from_raw(w, h, straight(px)).context("imagem vazia")?;
        if let Some(m) = recorte {
            let mut m = image::load_from_memory(m).context("o recorte do fundo não abriu")?.into_luma8();
            if m.dimensions() != (w, h) {
                m = imageops::resize(&m, w, h, imageops::FilterType::Nearest);
            }
            // O recorte já conta a transparência que a arte tinha; o menor dos dois nunca a desconta duas vezes.
            px.pixels_mut().zip(m.pixels()).for_each(|(p, m)| p.0[3] = p.0[3].min(m.0[0]));
        }
        Ok(px)
    }
}

fn png(px: &RgbaImage) -> Result<Vec<u8>> {
    let mut v = vec![];
    png::PngEncoder::new_with_quality(&mut v, png::CompressionType::Fast, png::FilterType::Up)
        .write_image(px, px.width(), px.height(), image::ExtendedColorType::Rgba8)?;
    Ok(v)
}

/// Reduz com as cores já multiplicadas pela transparência: sem isso o que está escondido mancha a borda da arte.
fn reduzir(mut px: RgbaImage, k: f64) -> RgbaImage {
    let lado = |v: u32| ((v as f64 * k).round() as u32).max(1);
    let (w, h) = (lado(px.width()), lado(px.height()));
    px.pixels_mut().filter(|p| p.0[3] < 255).for_each(|p| {
        let a = p.0[3] as u32;
        p.0[..3].iter_mut().for_each(|v| *v = ((*v as u32 * a + 127) / 255) as u8);
    });
    let mut px = imageops::resize(&px, w, h, imageops::FilterType::Lanczos3);
    px.pixels_mut().filter(|p| p.0[3] < 255).for_each(|p| {
        let a = p.0[3].max(1) as u32;
        p.0[..3].iter_mut().for_each(|v| *v = ((*v as u32 * 255 + a / 2) / a).min(255) as u8);
    });
    px
}

/// O JPEG sRGB, de pé e sequencial, entra no PDF como chegou, sem perder nada. O perfil e o EXIF ficam de fora: os
/// RIPs leem as imagens do PDF como sRGB, e um perfil anexado só daria a eles a chance de ler diferente.
fn jpeg_limpo(b: &[u8]) -> Option<Vec<u8>> {
    use image::{metadata::Orientation, ImageDecoder};
    if !b.starts_with(&[0xFF, 0xD8]) {
        return None;
    }
    let mut d = image::codecs::jpeg::JpegDecoder::new(std::io::Cursor::new(b)).ok()?;
    if d.orientation().ok()? != Orientation::NoTransforms {
        return None;
    }
    if let Some(p) = d.icc_profile().ok()? {
        let comeco = String::from_utf8_lossy(&p[..p.len().min(4096)]).replace('\0', "");
        if p.get(16..20) != Some(b"RGB ") || !comeco.contains("sRGB") {
            return None;
        }
    }
    let (mut out, mut i) = (vec![0xFF, 0xD8], 2);
    loop {
        let m = *b.get(i + 1)?;
        if b[i] != 0xFF {
            return None;
        }
        if m == 0xFF {
            i += 1;
            continue;
        }
        let n = 2 + u16::from_be_bytes([*b.get(i + 2)?, *b.get(i + 3)?]) as usize;
        let parte = b.get(i..i + n)?;
        match m {
            0xDA => {
                out.extend(&b[i..]);
                return Some(out);
            }
            // Só 8 bits sequencial, em cinza ou três cores.
            0xC0 | 0xC1 if parte[4] != 8 || !matches!(parte.get(9), Some(1 | 3)) => return None,
            0xC2..=0xC3 | 0xC5..=0xC7 | 0xC9..=0xCB | 0xCD..=0xCF => return None,
            0xE1 | 0xE2 => {}
            _ => out.extend(parte),
        }
        i += n;
    }
}

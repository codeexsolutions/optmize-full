//! Modos de saída e perfis ICC de impressora deste computador.

use anyhow::{bail, Result};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use trip_color::ProfileInfo;
use trip_rip::{Channel, DriverKind, Preset};

fn rotulo(p: &Preset) -> String {
    let (nome, resto) = match p.id.as_str() {
        i if i.starts_with("dtf-uv") => ("DTF UV", format!(", {} passadas", p.passes)),
        i if i.starts_with("dtf-textil") => ("DTF têxtil", format!(", {} passadas", p.passes)),
        "tiff-cmyk-wv" => ("TIFF CMYK com branco e verniz", String::new()),
        "tiff-cmyk" => ("TIFF CMYK", String::new()),
        _ => (p.name.as_str(), String::new()),
    };
    if p.xdpi == p.ydpi { format!("{nome}, {} dpi{resto}", p.xdpi) } else { format!("{nome}, {} × {} dpi{resto}", p.xdpi, p.ydpi) }
}

/// Perfis CMYK das pastas dadas e, depois, dos programas de cor instalados. Cada nome de arquivo entra uma vez.
pub fn catalogo(pastas: &[&str]) -> Value {
    let env = |v: &str| std::env::var_os(v).map(PathBuf::from).unwrap_or_default();
    let mut grupos = vec![("Seus perfis", pastas.iter().map(PathBuf::from).collect::<Vec<_>>())];
    let mut flexi = vec![];
    descer(&env("ProgramData").join("SAi"), 5, &["iccprofile"], &mut flexi);
    grupos.push(("Do Flexi", flexi));
    let mut corel = vec![];
    descer(&env("ProgramFiles").join("Corel"), 3, &["color"], &mut corel);
    corel.push(env("SystemRoot").join("System32/spool/drivers/color"));
    grupos.push(("Deste computador", corel));
    let modos = Preset::builtin();
    let mut vistos = std::collections::HashSet::new();
    let mut perfis = vec![];
    for (grupo, pastas) in grupos {
        for p in trip_color::scan(&pastas) {
            let arquivo = p.path.file_name().unwrap_or_default().to_string_lossy().into_owned();
            if p.space == "CMYK" && vistos.insert(arquivo.to_lowercase()) {
                let curvas: serde_json::Map<_, _> = modos
                    .iter()
                    .map(|m| (m.id.clone(), trip_rip::separate::factory(&Preset { icc: Some(p.path.clone()), ..m.clone() })))
                    .filter(|(_, c)| c.iter().any(|c| !c.is_empty()))
                    .map(|(id, c)| (id, json!(c)))
                    .collect();
                perfis.push(json!({ "caminho": p.path, "nome": p.name, "arquivo": arquivo, "grupo": grupo, "curvas": curvas }));
            }
        }
    }
    let modos: Vec<_> = modos
        .iter()
        .map(|p| {
            json!({
                "id": p.id, "nome": rotulo(p), "extensao": if p.driver == DriverKind::Prt { "prt" } else { "tif" },
                "branco": p.has(Channel::White), "verniz": p.has(Channel::Varnish), "larguraMm": p.media_width,
                "fabrica": {
                    "intent": p.intent, "totalLimit": p.total_limit, "limits": p.limits, "mirror": p.mirror, "curves": p.curves,
                    "white": p.white, "varnish": p.varnish,
                },
            })
        })
        .collect();
    json!({ "modos": modos, "perfis": perfis })
}

/// Junta as subpastas com um dos nomes, e as de dentro delas. `Install` traz os perfis de fábrica do Flexi e fica fora.
fn descer(pasta: &Path, fundo: u8, nomes: &[&str], out: &mut Vec<PathBuf>) {
    let dentro = |d: &Path| -> Vec<PathBuf> {
        let v = std::fs::read_dir(d).into_iter().flatten().flatten();
        v.filter(|e| e.file_type().is_ok_and(|t| t.is_dir())).map(|e| e.path()).collect()
    };
    for d in dentro(pasta) {
        let nome = d.file_name().unwrap_or_default().to_string_lossy().to_lowercase();
        if nomes.contains(&nome.as_str()) {
            out.extend(dentro(&d));
            out.push(d);
        } else if nome != "install" && fundo > 0 {
            descer(&d, fundo - 1, nomes, out);
        }
    }
}

pub fn conferir(f: &Path) -> Result<Value> {
    let p: ProfileInfo = trip_color::profile_info(f).map_err(|_| anyhow::anyhow!("este arquivo não é um perfil de cor ICC"))?;
    if p.space != "CMYK" {
        bail!("este perfil é {}: escolha o perfil da impressora, que é CMYK", p.space);
    }
    Ok(json!({ "nome": p.name }))
}

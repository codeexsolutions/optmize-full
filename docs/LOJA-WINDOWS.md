# Defender, assinatura e Microsoft Store

## O que acontecia

O Defender classificou o `optimize.exe` como `Trojan:Win32/Bearfoos.B!ml` em
2026-10-25 (instalando a 1.3.428) e em 2026-11-16. O `!ml` quer dizer que foi
palpite de um modelo, e não uma assinatura de vírus conhecido. A quarentena
levou o programa, os atalhos e o registro de instalado: era o "sumiu do
Windows".

Pesa contra nós o executável **não ter assinatura** e cada lançamento ter um
arquivo novo, que o Windows nunca viu.

O `.sig` que o build gera **não é** essa assinatura. Ele é do Tauri e serve
para o nosso atualizador; o Windows não o lê.

## Os caminhos

| Caminho | Custo | Serve? |
|---|---|---|
| Microsoft Store (MSIX) | R$ 0 | **Sim.** A Microsoft assina o pacote |
| Certificado OV de uma autoridade | pago, por ano | Sim, para o `.exe` do site. A reputação ainda leva tempo |
| Artifact Signing (Azure) | mensal | Não: empresa brasileira não é aceita (2026-12) |
| SignPath Foundation | R$ 0 | Não: exige licença de código aberto, sem parte proprietária |
| Certificado autoassinado | R$ 0 | Não: o Windows do cliente não confia nele |

Trocar Tauri por Electron não muda nada disto.

## Publicar na Store

1. Crie a conta em <https://partner.microsoft.com/dashboard>, tipo **Empresa**
   (é para quem publica em nome de um negócio). Não há taxa de registro.
2. Reserve o nome **CodeEx Optmize**, produto do tipo MSIX.
3. Em **Identidade do produto**, copie os três valores para o GitHub, em
   Settings → Secrets and variables → Actions → **Variables**:

   | Variável | No Partner Center |
   |---|---|
   | `LOJA_IDENTIDADE` | Package/Identity/Name |
   | `LOJA_EDITOR` | Package/Identity/Publisher (`CN=...`) |
   | `LOJA_EDITOR_NOME` | Package/Properties/PublisherDisplayName |

4. O próximo lançamento gera o pacote: Actions → Lançar → a rodada →
   Artifacts → `pacote-da-store`. Envie o `.msix` de dentro dele.
5. O envio pede justificativa para duas permissões:
   - `runFullTrust`: "Aplicativo de desktop Win32 com um servidor local próprio,
     que lê e grava os arquivos de produção escolhidos pelo usuário."
   - `unvirtualizedResources`: "Os moldes do usuário ficam na pasta AppData já
     usada pela versão instalada fora da Store, e não podem ser apagados ao
     desinstalar o aplicativo."
6. A revisão entra no programa: dê a ela uma conta de teste já liberada, nas
   notas para certificação.

A cópia da Store não usa o nosso atualizador (`veio_da_loja`, em `main.rs`):
quem atualiza é a Store, a cada pacote enviado e aprovado. Cliente que troca o
`.exe` pela Store desinstala o antigo **sem** marcar a opção de apagar os dados.

## Enquanto a Store não aprova

A cada versão que o Defender pegar, conteste em
<https://www.microsoft.com/en-us/wdsi/filesubmission>, como **Software
developer**, enviando o `optimize.exe` instalado e o instalador, com o nome da
detecção (`Trojan:Win32/Bearfoos.B!ml`). A liberação vale para aquele arquivo:
um lançamento novo pode ser pego de novo. Juntar mudanças em menos lançamentos
ajuda.

No cliente: Segurança do Windows → Proteção contra vírus e ameaças → Histórico
de proteção → o item do Optimize → **Restaurar**. Não peça para desligar o
Defender.

Programa que abre e mostra "instalação incompleta": o motivo fica em
`%APPDATA%\br.com.optimize.desktop\falhas-ao-abrir.log`.

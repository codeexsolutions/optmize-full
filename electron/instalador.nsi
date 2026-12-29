; ===========================================================================
; O INSTALADOR DO OPTIMIZE EM ELECTRON
; ===========================================================================
;
; Compilado pelo empacotar/electron.js. Instala POR CIMA do Optimize em Tauri:
; mesma pasta, mesmo `optimize.exe` e mesmas chaves do registro, então atalhos
; e ícones fixados continuam valendo. Entende os parâmetros com que o
; atualizador do Tauri o abre: /S (calado) /UPDATE /R (reabrir no fim).
;
; NADA É APAGADO ANTES DE A VERSÃO NOVA ESTAR NO LUGAR:
;   1. extrai tudo em `novo.tmp`, com o programa ainda aberto;
;   2. fecha o programa;
;   3. guarda a versão antiga em `antigo.tmp`, item por item;
;   4. põe a nova no lugar, e só então apaga a antiga.
; Se algo travar no 3 ou no 4, ou o antivírus apagar o programa novo, a antiga
; volta inteira e é reaberta.
;
; A ATUALIZAÇÃO APARECE NA TELA (2026-12-29). O atualizador abre isto com /S, e
; num PC lento eram minutos com o programa fechado e nada à vista: parecia que
; ele tinha sumido. Com /UPDATE a janela mostra só o andamento e fecha sozinha.
;
; ITEM POR ITEM, e não a pasta toda: quem escolheu instalar numa pasta com
; outras coisas dentro não pode perdê-las. A lista (itens.nsh) sai do build.
;
; Os dados de quem usa não moram aqui, e nada neste arquivo os toca.

Unicode true
; Não é lzma: com o Electron e o motor (500 MB) ele levava 5 minutos para abrir,
; com o programa fechado e nada na tela. O zlib baixa mais e troca bem mais rápido.
SetCompressor zlib
RequestExecutionLevel user
ManifestDPIAware true
!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
!include "${ITENS}"

!define DESINSTALAR "Software\Microsoft\Windows\CurrentVersion\Uninstall\${NOME}"
!define PASTA_SALVA "Software\Optimize\${NOME}"

Name "${VISIVEL}"
OutFile "${SAIDA}"
InstallDir ""
BrandingText "CodeEx Solutions"
VIProductVersion "${VERSAO}.0"
VIAddVersionKey /LANG=1046 "ProductName" "${VISIVEL}"
VIAddVersionKey /LANG=1046 "FileDescription" "Instalador do ${VISIVEL}"
VIAddVersionKey /LANG=1046 "CompanyName" "CodeEx Solutions"
VIAddVersionKey /LANG=1046 "LegalCopyright" "© 2026 CodeEx Solutions"
VIAddVersionKey /LANG=1046 "FileVersion" "${VERSAO}"
VIAddVersionKey /LANG=1046 "ProductVersion" "${VERSAO}"

!define MUI_ICON "${ICONES}\icon.ico"
!define MUI_UNICON "${ICONES}\icon.ico"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP "${ICONES}\instalador-cabecalho.bmp"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${ICONES}\instalador-lateral.bmp"
!define MUI_PAGE_CUSTOMFUNCTION_PRE PularNaAtualizacao
!insertmacro MUI_PAGE_WELCOME
!define MUI_PAGE_CUSTOMFUNCTION_PRE PularNaAtualizacao
!insertmacro MUI_PAGE_DIRECTORY
!define MUI_PAGE_CUSTOMFUNCTION_SHOW TrazerParaFrente
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_PAGE_CUSTOMFUNCTION_PRE PularNaAtualizacao
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"

Var Atualizando
Var Reabrir
Var JaTinha
Var Falhou

Function PularNaAtualizacao
  ${If} $Atualizando == "1"
    Abort
  ${EndIf}
FunctionEnd
Function TrazerParaFrente
  BringToFront
FunctionEnd

; Sem `/T`: na atualização o instalador é filho do programa, e cairia junto.
; O servidor tem nome próprio e é encerrado por ele.
!macro FECHAR
  nsExec::Exec '"$SYSDIR\taskkill.exe" /F /IM "${EXE}"'
  Pop $0
  !ifndef PROVA
    nsExec::Exec '"$SYSDIR\taskkill.exe" /F /IM "optimize-servidor.exe"'
    Pop $0
  !endif
!macroend

; Move um item, insistindo: o antivírus e um processo que acabou de morrer
; soltam os arquivos em segundos.
Function Mover ; pilha: destino, origem
  Pop $R1
  Pop $R0
  ${IfNot} ${FileExists} "$R0"
    Return
  ${EndIf}
  ${For} $R2 1 15
    ClearErrors
    Rename "$R0" "$R1"
    ${IfNot} ${Errors}
      Return
    ${EndIf}
    !insertmacro FECHAR
    Sleep 700
  ${Next}
  StrCpy $Falhou "$R0"
FunctionEnd

!macro MOVER DE PARA
  ${If} $Falhou == ""
    Push "${DE}"
    Push "${PARA}"
    Call Mover
  ${EndIf}
!macroend

!macro GUARDAR ITEM
  !insertmacro MOVER "$INSTDIR\${ITEM}" "$INSTDIR\antigo.tmp\${ITEM}"
!macroend
!macro COLOCAR ITEM
  !insertmacro MOVER "$INSTDIR\novo.tmp\${ITEM}" "$INSTDIR\${ITEM}"
!macroend
; O que está em `antigo.tmp` volta para o lugar, por cima do que houver.
!macro DEVOLVER ITEM
  ${If} ${FileExists} "$INSTDIR\antigo.tmp\${ITEM}"
    RMDir /r "$INSTDIR\${ITEM}"
    Delete "$INSTDIR\${ITEM}"
    StrCpy $Falhou ""
    !insertmacro MOVER "$INSTDIR\antigo.tmp\${ITEM}" "$INSTDIR\${ITEM}"
  ${EndIf}
!macroend
!macro APAGAR ITEM
  RMDir /r "$INSTDIR\${ITEM}"
  Delete "$INSTDIR\${ITEM}"
!macroend

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "O Optmize precisa do Windows de 64 bits." /SD IDOK
    Abort
  ${EndIf}
  ; Dois instaladores ao mesmo tempo trocariam os arquivos um do outro.
  System::Call 'kernel32::CreateMutex(p 0, i 1, t "${NOME}-instalador") p .r1 ?e'
  Pop $0
  ${If} $0 = 183
    Abort
  ${EndIf}

  ${GetParameters} $R0
  StrCpy $Atualizando "0"
  ClearErrors
  ${GetOptions} $R0 "/UPDATE" $R1
  ${IfNot} ${Errors}
    StrCpy $Atualizando "1"
    SetSilent normal
    SetAutoClose true
  ${EndIf}
  StrCpy $Reabrir "0"
  ClearErrors
  ${GetOptions} $R0 "/R" $R1
  ${IfNot} ${Errors}
    StrCpy $Reabrir "1"
  ${EndIf}

  ${If} $INSTDIR == ""
    ReadRegStr $INSTDIR HKCU "${PASTA_SALVA}" ""
  ${EndIf}
  ${If} $INSTDIR == ""
    StrCpy $INSTDIR "$LOCALAPPDATA\${NOME}"
  ${EndIf}
FunctionEnd

Function Desistir
  SetOutPath "$TEMP"
  RMDir /r "$INSTDIR\novo.tmp"
  ${If} $Atualizando == "1"
  ${AndIf} ${FileExists} "$INSTDIR\${EXE}"
    Exec '"$INSTDIR\${EXE}"'
  ${EndIf}
  SetErrorLevel 2
FunctionEnd

; Na atualização a janela fecha junto com o aviso: o programa antigo já reabriu.
Function Encerrar
  ${If} $Atualizando == "1"
    Quit
  ${EndIf}
  Abort
FunctionEnd

Section "Optimize"
  StrCpy $Falhou ""
  StrCpy $JaTinha "0"

  ; Uma troca que foi cortada no meio (queda de luz): a antiga volta antes.
  ${If} ${FileExists} "$INSTDIR\antigo.tmp\*.*"
    !insertmacro FECHAR
    !insertmacro CADA_ITEM DEVOLVER
    StrCpy $Falhou ""
  ${EndIf}
  RMDir /r "$INSTDIR\antigo.tmp"
  RMDir /r "$INSTDIR\novo.tmp"
  ${If} ${FileExists} "$INSTDIR\${EXE}"
    StrCpy $JaTinha "1"
  ${EndIf}

  SetDetailsPrint both
  DetailPrint "Preparando o Optmize ${VERSAO}. Não desligue o computador."
  SetDetailsPrint listonly
  ClearErrors
  SetOutPath "$INSTDIR\novo.tmp"
  File /r "${PROGRAMA}\*.*"
  WriteUninstaller "$INSTDIR\novo.tmp\uninstall.exe"
  ${If} ${Errors}
    Call Desistir
    MessageBox MB_OK|MB_ICONSTOP|MB_TOPMOST|MB_SETFOREGROUND "Não deu para extrair o Optmize. Confira o espaço em disco e tente de novo." /SD IDOK
    Call Encerrar
  ${EndIf}
  SetOutPath "$TEMP"

  SetDetailsPrint both
  DetailPrint "Quase pronto: trocando a versão"
  SetDetailsPrint listonly
  !insertmacro FECHAR
  Sleep 700
  CreateDirectory "$INSTDIR\antigo.tmp"
  !insertmacro CADA_ITEM GUARDAR
  !insertmacro CADA_ITEM COLOCAR
  ${If} $Falhou != ""
    StrCpy $R9 $Falhou
    !insertmacro CADA_ITEM DEVOLVER
    RMDir "$INSTDIR\antigo.tmp"
    Call Desistir
    MessageBox MB_OK|MB_ICONEXCLAMATION|MB_TOPMOST|MB_SETFOREGROUND "Outro programa está usando os arquivos do Optmize (costuma ser o antivírus):$\n$R9$\n$\nA versão instalada continua como estava. Espere um minuto e tente de novo." /SD IDOK
    Call Encerrar
  ${EndIf}
  ; O antivírus às vezes apaga o programa segundos depois de ele chegar. A antiga
  ; ainda está guardada: ela volta, em vez de a pessoa ficar sem nada.
  Sleep 1500
  ${IfNot} ${FileExists} "$INSTDIR\${EXE}"
    !insertmacro CADA_ITEM DEVOLVER
    RMDir "$INSTDIR\antigo.tmp"
    Call Desistir
    MessageBox MB_OK|MB_ICONEXCLAMATION|MB_TOPMOST|MB_SETFOREGROUND "O antivírus deste computador apagou o Optmize durante a instalação. Libere o Optmize no antivírus e instale de novo." /SD IDOK
    Call Encerrar
  ${EndIf}
  RMDir /r "$INSTDIR\antigo.tmp"
  RMDir /r "$INSTDIR\novo.tmp"

  ; As mesmas chaves que o instalador do Tauri escreve.
  WriteRegStr HKCU "${PASTA_SALVA}" "" "$INSTDIR"
  WriteRegStr HKCU "${DESINSTALAR}" "MainBinaryName" "${EXE}"
  WriteRegStr HKCU "${DESINSTALAR}" "DisplayName" "${VISIVEL}"
  WriteRegStr HKCU "${DESINSTALAR}" "DisplayIcon" '"$INSTDIR\${EXE}"'
  WriteRegStr HKCU "${DESINSTALAR}" "DisplayVersion" "${VERSAO}"
  WriteRegStr HKCU "${DESINSTALAR}" "Publisher" "Optimize"
  WriteRegStr HKCU "${DESINSTALAR}" "InstallLocation" '"$INSTDIR"'
  WriteRegStr HKCU "${DESINSTALAR}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKCU "${DESINSTALAR}" "NoModify" 1
  WriteRegDWORD HKCU "${DESINSTALAR}" "NoRepair" 1
  WriteRegDWORD HKCU "${DESINSTALAR}" "EstimatedSize" ${TAMANHO_KB}

  ; Atalhos só na primeira instalação: quem apagou o da área de trabalho não o
  ; vê voltar a cada atualização, e os que existem já apontam para este exe.
  ; Os do Tauri se chamavam "Optimize": são renomeados, não duplicados.
  !ifndef PROVA
    ${If} $JaTinha == "0"
      SetOutPath "$INSTDIR"
      CreateShortcut "$SMPROGRAMS\${VISIVEL}.lnk" "$INSTDIR\${EXE}"
      CreateShortcut "$DESKTOP\${VISIVEL}.lnk" "$INSTDIR\${EXE}"
      SetOutPath "$TEMP"
      Delete "$SMPROGRAMS\${NOME}.lnk"
      Delete "$DESKTOP\${NOME}.lnk"
    ${Else}
      Rename "$SMPROGRAMS\${NOME}.lnk" "$SMPROGRAMS\${VISIVEL}.lnk"
      Rename "$DESKTOP\${NOME}.lnk" "$DESKTOP\${VISIVEL}.lnk"
      ; No menu Iniciar ele tem de existir sempre: é onde a pessoa o procura.
      ${IfNot} ${FileExists} "$SMPROGRAMS\${VISIVEL}.lnk"
        SetOutPath "$INSTDIR"
        CreateShortcut "$SMPROGRAMS\${VISIVEL}.lnk" "$INSTDIR\${EXE}"
        SetOutPath "$TEMP"
      ${EndIf}
    ${EndIf}
  !endif
  ; O Windows guarda ícone por caminho: sem o aviso, o antigo continua na tela.
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ${If} ${FileExists} "$SYSDIR\ie4uinit.exe"
    ExecWait '"$SYSDIR\ie4uinit.exe" -show'
  ${EndIf}
SectionEnd

Function .onInstSuccess
  ${If} $Reabrir == "1"
    Exec '"$INSTDIR\${EXE}"'
  ${EndIf}
FunctionEnd

Section "Uninstall"
  !insertmacro FECHAR
  Sleep 700
  !insertmacro CADA_ITEM APAGAR
  RMDir /r "$INSTDIR\novo.tmp"
  RMDir /r "$INSTDIR\antigo.tmp"
  RMDir "$INSTDIR" ; só se ficou vazia
  !ifndef PROVA
    Delete "$SMPROGRAMS\${NOME}.lnk"
    Delete "$DESKTOP\${NOME}.lnk"
    Delete "$SMPROGRAMS\${VISIVEL}.lnk"
    Delete "$DESKTOP\${VISIVEL}.lnk"
  !endif
  DeleteRegKey HKCU "${DESINSTALAR}"
  DeleteRegKey HKCU "${PASTA_SALVA}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ; Os moldes e a conta ficam: quem reinstala encontra tudo.
SectionEnd

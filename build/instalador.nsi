; Instalador da Orluva (NSIS). Gerar: makensis -DVERSAO=1.11.0 -DORIGEM="../dist/win-unpacked" build/instalador.nsi
; O app se chamava Radar de Clientes até a versão 10. As chaves do registro continuam as antigas para instalar por cima.
Unicode true
!include "MUI2.nsh"
!define NOME "Orluva"
!define ANTIGO "Radar de Clientes"
!define PASTA_REG "Software\Microsoft\Windows\CurrentVersion\Uninstall\RadarDeClientes"
Name "${NOME}"
OutFile "..\dist\Orluva-Instalador-${VERSAO}.exe"
InstallDir "$LOCALAPPDATA\Programs\${NOME}"
InstallDirRegKey HKCU "Software\RadarDeClientes" "Pasta"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64
VIProductVersion "${VERSAO}.0"
VIAddVersionKey "ProductName" "${NOME}"
VIAddVersionKey "FileDescription" "Instalador da ${NOME}"
VIAddVersionKey "FileVersion" "${VERSAO}"
VIAddVersionKey "ProductVersion" "${VERSAO}"
VIAddVersionKey "LegalCopyright" "Orluva"
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${NOME}.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir a ${NOME} agora"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"

Section "Instalar"
  ; Pede para o app fechar, se estiver aberto (sem forçar).
  nsExec::Exec 'taskkill /IM "${ANTIGO}.exe"'
  Pop $0
  nsExec::Exec 'taskkill /IM "${NOME}.exe"'
  Pop $0
  Sleep 1500
  SetOutPath "$INSTDIR"
  File /r "${ORIGEM}\*.*"
  File "icon.ico"
  ; Tira o programa e os atalhos com o nome antigo. Os dados ficam em %APPDATA% e não são tocados.
  Delete "$INSTDIR\${ANTIGO}.exe"
  Delete "$DESKTOP\${ANTIGO}.lnk"
  RMDir /r "$SMPROGRAMS\${ANTIGO}"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  CreateShortCut "$DESKTOP\${NOME}.lnk" "$INSTDIR\${NOME}.exe" "" "$INSTDIR\icon.ico"
  CreateDirectory "$SMPROGRAMS\${NOME}"
  CreateShortCut "$SMPROGRAMS\${NOME}\${NOME}.lnk" "$INSTDIR\${NOME}.exe" "" "$INSTDIR\icon.ico"
  CreateShortCut "$SMPROGRAMS\${NOME}\Desinstalar.lnk" "$INSTDIR\Desinstalar.exe"
  WriteRegStr HKCU "Software\RadarDeClientes" "Pasta" "$INSTDIR"
  WriteRegStr HKCU "${PASTA_REG}" "DisplayName" "${NOME}"
  WriteRegStr HKCU "${PASTA_REG}" "DisplayVersion" "${VERSAO}"
  WriteRegStr HKCU "${PASTA_REG}" "Publisher" "Orluva"
  WriteRegStr HKCU "${PASTA_REG}" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${PASTA_REG}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegDWORD HKCU "${PASTA_REG}" "NoModify" 1
  WriteRegDWORD HKCU "${PASTA_REG}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  ; Os seus dados (funil, ajustes) ficam em %APPDATA% e não são apagados.
  Delete "$DESKTOP\${NOME}.lnk"
  RMDir /r "$SMPROGRAMS\${NOME}"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${PASTA_REG}"
  DeleteRegKey HKCU "Software\RadarDeClientes"
SectionEnd

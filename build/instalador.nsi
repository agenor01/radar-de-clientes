; Instalador do Radar de Clientes (NSIS). Gerar: makensis -DVERSAO=1.1.0 -DORIGEM="dist/Radar de Clientes" build/instalador.nsi
Unicode true
!include "MUI2.nsh"
!define NOME "Radar de Clientes"
!define PASTA_REG "Software\Microsoft\Windows\CurrentVersion\Uninstall\RadarDeClientes"
Name "${NOME}"
OutFile "..\dist\Radar-de-Clientes-Instalador-${VERSAO}.exe"
InstallDir "$LOCALAPPDATA\Programs\${NOME}"
InstallDirRegKey HKCU "Software\RadarDeClientes" "Pasta"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64
VIProductVersion "${VERSAO}.0"
VIAddVersionKey "ProductName" "${NOME}"
VIAddVersionKey "FileDescription" "Instalador do ${NOME}"
VIAddVersionKey "FileVersion" "${VERSAO}"
VIAddVersionKey "ProductVersion" "${VERSAO}"
VIAddVersionKey "LegalCopyright" "Radar de Clientes"
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${NOME}.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir o ${NOME} agora"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"

Section "Instalar"
  SetOutPath "$INSTDIR"
  File /r "${ORIGEM}\*.*"
  File "icon.ico"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  CreateShortCut "$DESKTOP\${NOME}.lnk" "$INSTDIR\${NOME}.exe" "" "$INSTDIR\icon.ico"
  CreateDirectory "$SMPROGRAMS\${NOME}"
  CreateShortCut "$SMPROGRAMS\${NOME}\${NOME}.lnk" "$INSTDIR\${NOME}.exe" "" "$INSTDIR\icon.ico"
  CreateShortCut "$SMPROGRAMS\${NOME}\Desinstalar.lnk" "$INSTDIR\Desinstalar.exe"
  WriteRegStr HKCU "Software\RadarDeClientes" "Pasta" "$INSTDIR"
  WriteRegStr HKCU "${PASTA_REG}" "DisplayName" "${NOME}"
  WriteRegStr HKCU "${PASTA_REG}" "DisplayVersion" "${VERSAO}"
  WriteRegStr HKCU "${PASTA_REG}" "Publisher" "Radar de Clientes"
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

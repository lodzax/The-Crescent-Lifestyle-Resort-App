; Client installer: a desktop shortcut that opens the application on the server. Nothing else is installed.
Unicode true
!include MUI2.nsh
!include nsDialogs.nsh
!include LogicLib.nsh

!define APPNAME "The Crescent Lifestyle"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\CrescentLifestyleClient"

Name "${APPNAME} Client"
OutFile "${OUTFILE}"
InstallDir "$PROGRAMFILES\Crescent Lifestyle Client"
RequestExecutionLevel admin
!define MUI_ICON "crescent.ico"
!define MUI_UNICON "crescent.ico"

Var Server
Var Port
Var hServer
Var hPort

!insertmacro MUI_PAGE_WELCOME
Page custom ServerPage ServerLeave
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  StrCpy $Port "8080"
FunctionEnd

Function ServerPage
  !insertmacro MUI_HEADER_TEXT "Connect to the server" "Enter the computer where the server was installed."
  nsDialogs::Create 1018
  Pop $0
  ${NSD_CreateLabel} 0 0 100% 20u "The server's name or IP address is listed in 'Client addresses' on the server's Start menu."
  Pop $0
  ${NSD_CreateLabel} 0 28u 32% 12u "Server name or IP"
  Pop $0
  ${NSD_CreateText} 34% 26u 66% 12u "$Server"
  Pop $hServer
  ${NSD_CreateLabel} 0 46u 32% 12u "Port"
  Pop $0
  ${NSD_CreateNumber} 34% 44u 20% 12u "$Port"
  Pop $hPort
  nsDialogs::Show
FunctionEnd

Function ServerLeave
  ${NSD_GetText} $hServer $Server
  ${NSD_GetText} $hPort $Port
  ; only letters, digits, dots and hyphens, so the value is safe inside a shortcut
  StrCpy $1 0
  loop:
    StrCpy $2 $Server 1 $1
    StrCmp $2 "" done
    StrCpy $3 0
    next:
      StrCpy $4 "abcdefghijklmnopqrstuvwxyz0123456789.-" 1 $3
      StrCmp $4 "" bad
      StrCmp $4 $2 ok
      IntOp $3 $3 + 1
      Goto next
    ok:
    IntOp $1 $1 + 1
    Goto loop
  done:
  ${If} $1 > 0
  ${AndIf} $Port >= 1
  ${AndIf} $Port <= 65535
    Return
  ${EndIf}
  bad:
  MessageBox MB_ICONEXCLAMATION "Enter just the server name or IP address (for example RESORT-SERVER or 192.168.1.10) and a port."
  Abort
FunctionEnd

Section "Client"
  SetShellVarContext all
  SetOutPath "$INSTDIR"
  File "crescent.ico"
  WriteUninstaller "$INSTDIR\uninstall.exe"

  ; Prefer a window without browser toolbars (Microsoft Edge), else the default browser
  StrCpy $0 "$PROGRAMFILES32\Microsoft\Edge\Application\msedge.exe"
  ${IfNot} ${FileExists} $0
    StrCpy $0 "$PROGRAMFILES64\Microsoft\Edge\Application\msedge.exe"
  ${EndIf}
  ${If} ${FileExists} $0
    CreateShortcut "$DESKTOP\${APPNAME}.lnk" "$0" "--app=http://$Server:$Port" "$INSTDIR\crescent.ico"
    CreateShortcut "$SMPROGRAMS\${APPNAME}.lnk" "$0" "--app=http://$Server:$Port" "$INSTDIR\crescent.ico"
  ${Else}
    WriteINIStr "$DESKTOP\${APPNAME}.url" "InternetShortcut" "URL" "http://$Server:$Port"
    WriteINIStr "$SMPROGRAMS\${APPNAME}.url" "InternetShortcut" "URL" "http://$Server:$Port"
  ${EndIf}

  WriteRegStr HKLM "${UNKEY}" "DisplayName" "${APPNAME} Client"
  WriteRegStr HKLM "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "${UNKEY}" "DisplayIcon" "$INSTDIR\crescent.ico"
  WriteRegStr HKLM "${UNKEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
SectionEnd

Section "Uninstall"
  SetShellVarContext all
  Delete "$DESKTOP\${APPNAME}.lnk"
  Delete "$DESKTOP\${APPNAME}.url"
  Delete "$SMPROGRAMS\${APPNAME}.lnk"
  Delete "$SMPROGRAMS\${APPNAME}.url"
  Delete "$INSTDIR\crescent.ico"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKLM "${UNKEY}"
SectionEnd

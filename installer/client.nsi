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
Var Rest
Var Allowed
Var Url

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
  ; A name or IP address (with the port below), or a full address such as https://resort.example.com.
  ; Only letters, digits, dots and hyphens (and a colon in a full address), so the value is safe inside a file.
  StrCpy $Rest $Server
  StrCpy $Allowed "abcdefghijklmnopqrstuvwxyz0123456789.-"
  StrCpy $Url "http://$Server:$Port"
  StrCpy $2 $Server 8
  ${If} $2 == "https://"
    StrCpy $Rest $Server "" 8
    StrCpy $Allowed "abcdefghijklmnopqrstuvwxyz0123456789.-:"
    StrCpy $Url $Server
  ${Else}
    StrCpy $2 $Server 7
    ${If} $2 == "http://"
      StrCpy $Rest $Server "" 7
      StrCpy $Allowed "abcdefghijklmnopqrstuvwxyz0123456789.-:"
      StrCpy $Url $Server
    ${EndIf}
  ${EndIf}
  StrCpy $1 0
  loop:
    StrCpy $2 $Rest 1 $1
    StrCmp $2 "" done
    StrCpy $3 0
    next:
      StrCpy $4 $Allowed 1 $3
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
  MessageBox MB_ICONEXCLAMATION "Enter the server name or IP address (for example RESORT-SERVER or 192.168.1.10) and a port, or a full address such as https://resort.example.com."
  Abort
FunctionEnd

Section "Client"
  SetShellVarContext all
  ; An agent left running by an earlier install has to stop before its files are replaced
  nsExec::Exec 'taskkill /F /IM crescent-client.exe'
  Sleep 800
  SetOutPath "$INSTDIR"
  File /r "${STAGE}\*.*"
  File "crescent.ico"
  File "client-launch.vbs"
  WriteUninstaller "$INSTDIR\uninstall.exe"

  ; Where the server is. The agent on this computer passes requests to it and keeps working when it cannot be reached.
  FileOpen $0 "$INSTDIR\agent.json" w
  FileWrite $0 '{ "server": "$Url", "port": 8787 }'
  FileClose $0

  CreateShortcut "$DESKTOP\${APPNAME}.lnk" "$SYSDIR\wscript.exe" '"$INSTDIR\client-launch.vbs"' "$INSTDIR\crescent.ico"
  CreateShortcut "$SMPROGRAMS\${APPNAME}.lnk" "$SYSDIR\wscript.exe" '"$INSTDIR\client-launch.vbs"' "$INSTDIR\crescent.ico"

  ; Starts the agent when someone signs in to Windows, so saved sales are sent as soon as the server is reachable
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Run" "CrescentClientAgent" '"$SYSDIR\wscript.exe" "$INSTDIR\client-launch.vbs" /agent'
  Exec '"$SYSDIR\wscript.exe" "$INSTDIR\client-launch.vbs" /agent'

  WriteRegStr HKLM "${UNKEY}" "DisplayName" "${APPNAME} Client"
  WriteRegStr HKLM "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "${UNKEY}" "DisplayIcon" "$INSTDIR\crescent.ico"
  WriteRegStr HKLM "${UNKEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
SectionEnd

Section "Uninstall"
  SetShellVarContext all
  nsExec::Exec 'taskkill /F /IM crescent-client.exe'
  Sleep 800
  DeleteRegValue HKLM "Software\Microsoft\Windows\CurrentVersion\Run" "CrescentClientAgent"
  Delete "$DESKTOP\${APPNAME}.lnk"
  Delete "$DESKTOP\${APPNAME}.url"
  Delete "$SMPROGRAMS\${APPNAME}.lnk"
  Delete "$SMPROGRAMS\${APPNAME}.url"
  Delete "$INSTDIR\crescent-client.exe"
  Delete "$INSTDIR\agent.cjs"
  Delete "$INSTDIR\agent.json"
  Delete "$INSTDIR\client-launch.vbs"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\crescent.ico"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKLM "${UNKEY}"
  ; Each person's saved copy of the app, and any sales not yet sent to the server, stay in their own folder
  MessageBox MB_ICONINFORMATION "The client was removed. Anything saved for working offline, including sales not yet sent to the server, is kept in each person's %LOCALAPPDATA%\Crescent Lifestyle Client folder. Install the client again and connect to the server to send those sales."
SectionEnd

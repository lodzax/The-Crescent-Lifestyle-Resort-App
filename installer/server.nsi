; Server installer: application, Node.js runtime and MySQL. Built by build.sh.
Unicode true
!include MUI2.nsh
!include nsDialogs.nsh
!include LogicLib.nsh
!include x64.nsh

!define APPNAME "The Crescent Lifestyle"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\CrescentLifestyle"
; Sysnative: run the 64-bit PowerShell from this 32-bit installer
!define PS '"$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File'

Name "${APPNAME} Server"
OutFile "${OUTFILE}"
InstallDir "$PROGRAMFILES64\Crescent Lifestyle"
RequestExecutionLevel admin
SetCompressor /SOLID lzma
!define MUI_ICON "crescent.ico"
!define MUI_UNICON "crescent.ico"

Var Upgrade
Var Port
Var AdminName
Var AdminEmail
Var AdminPassword
Var hName
Var hEmail
Var hPassword
Var hConfirm
Var hPort

!insertmacro MUI_PAGE_WELCOME
Page custom SettingsPage SettingsLeave
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Open ${APPNAME} in the web browser"
!define MUI_FINISHPAGE_RUN_FUNCTION OpenApp
!define MUI_FINISHPAGE_SHOWREADME "$INSTDIR\Client addresses.txt"
!define MUI_FINISHPAGE_SHOWREADME_TEXT "Show the addresses for client computers"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "${APPNAME} needs 64-bit Windows 10, Windows Server 2016 or newer."
    Abort
  ${EndIf}
  SetRegView 64
  SetShellVarContext all
  StrCpy $INSTDIR "$PROGRAMFILES64\Crescent Lifestyle" ; ignores /D=
  ReadRegStr $Port HKLM "${UNKEY}" "Port"
  ${If} $Port == ""
    StrCpy $Port "8080"
  ${EndIf}
  StrCpy $Upgrade "0"
  ${If} ${FileExists} "$APPDATA\CrescentLifestyle\config.json"
    StrCpy $Upgrade "1"
  ${EndIf}
FunctionEnd

Function SettingsPage
  !insertmacro MUI_HEADER_TEXT "Server settings" "The first administrator account and the network port."
  nsDialogs::Create 1018
  Pop $0
  ${If} $Upgrade == "1"
    ${NSD_CreateLabel} 0 0 100% 20u "Existing data was found and will be kept. Leave the account fields empty, or fill them in to reset an administrator's password."
  ${Else}
    ${NSD_CreateLabel} 0 0 100% 20u "Create the account you will sign in with first. Add other staff later under User Management."
  ${EndIf}
  Pop $0
  ${NSD_CreateLabel} 0 26u 32% 12u "Full name"
  Pop $0
  ${NSD_CreateText} 34% 24u 66% 12u "$AdminName"
  Pop $hName
  ${NSD_CreateLabel} 0 42u 32% 12u "Email (used to sign in)"
  Pop $0
  ${NSD_CreateText} 34% 40u 66% 12u "$AdminEmail"
  Pop $hEmail
  ${NSD_CreateLabel} 0 58u 32% 12u "Password (8+ characters)"
  Pop $0
  ${NSD_CreatePassword} 34% 56u 66% 12u ""
  Pop $hPassword
  ${NSD_CreateLabel} 0 74u 32% 12u "Confirm password"
  Pop $0
  ${NSD_CreatePassword} 34% 72u 66% 12u ""
  Pop $hConfirm
  ${NSD_CreateLabel} 0 96u 32% 12u "Web port"
  Pop $0
  ${NSD_CreateNumber} 34% 94u 20% 12u "$Port"
  Pop $hPort
  nsDialogs::Show
FunctionEnd

Function SettingsLeave
  ${NSD_GetText} $hName $AdminName
  ${NSD_GetText} $hEmail $AdminEmail
  ${NSD_GetText} $hPassword $AdminPassword
  ${NSD_GetText} $hConfirm $1
  ${NSD_GetText} $hPort $Port
  ${If} $Port < 1
  ${OrIf} $Port > 65535
  ${OrIf} $Port = 3307
    MessageBox MB_ICONEXCLAMATION "Enter a web port between 1 and 65535 (not 3307, which the database uses)."
    Abort
  ${EndIf}
  ${If} $Upgrade == "1"
  ${AndIf} "$AdminEmail$AdminPassword" == ""
    Return
  ${EndIf}
  ${If} $AdminName == ""
  ${OrIf} $AdminEmail == ""
    MessageBox MB_ICONEXCLAMATION "Enter the administrator's name and email address."
    Abort
  ${EndIf}
  Push $AdminEmail
  Call IsEmail
  Pop $0
  ${If} $0 != "1"
    MessageBox MB_ICONEXCLAMATION "Enter a valid email address, such as manager@crescent.com."
    Abort
  ${EndIf}
  StrLen $0 $AdminPassword
  ${If} $0 < 8
    MessageBox MB_ICONEXCLAMATION "The password must be at least 8 characters."
    Abort
  ${EndIf}
  StrCmpS $AdminPassword $1 +3
    MessageBox MB_ICONEXCLAMATION "The passwords do not match."
    Abort
FunctionEnd

; Pushes "1" when the text looks like name@domain.tld without spaces
Function IsEmail
  Exch $R0
  Push $R1
  Push $R2
  Push $R3
  Push $R4
  StrCpy $R1 0  ; index
  StrCpy $R2 -1 ; position of @
  StrCpy $R4 0  ; dot seen after @
  loop:
    StrCpy $R3 $R0 1 $R1
    StrCmp $R3 "" done
    StrCmp $R3 " " bad
    ${If} $R3 == "@"
      IntCmp $R2 -1 0 bad bad
      IntCmp $R1 0 bad
      StrCpy $R2 $R1
    ${ElseIf} $R3 == "."
    ${AndIf} $R2 >= 0
      StrCpy $R4 1
    ${EndIf}
    IntOp $R1 $R1 + 1
    Goto loop
  done:
    StrCmp $R4 1 0 bad
    StrCpy $R0 "1"
    Goto end
  bad:
    StrCpy $R0 "0"
  end:
  Pop $R4
  Pop $R3
  Pop $R2
  Pop $R1
  Exch $R0
FunctionEnd

Function OpenApp
  ExecShell "open" "http://localhost:$Port"
FunctionEnd

Section "Server"
  SetShellVarContext all
  SetRegView 64

  DetailPrint "Stopping any running copy..."
  InitPluginsDir
  File "/oname=$PLUGINSDIR\server-setup.ps1" "server-setup.ps1"
  nsExec::ExecToLog '${PS} "$PLUGINSDIR\server-setup.ps1" -Mode stop -InstallDir "$INSTDIR"'
  Pop $0
  ${If} $0 != "0"
    MessageBox MB_ICONSTOP "The running application could not be stopped. Restart the computer and run the installer again."
    Abort
  ${EndIf}

  ; Replace program folders completely so no old files linger. Data lives in ProgramData and is not touched.
  RMDir /r "$INSTDIR\app"
  SetOutPath "$INSTDIR"
  File /r "${STAGE}\*.*"
  File "server-setup.ps1"
  File "backup.ps1"
  File "crescent.ico"

  DetailPrint "Installing the Microsoft Visual C++ runtime..."
  ExecWait '"$INSTDIR\redist\vc_redist.x64.exe" /install /quiet /norestart' $0
  ${If} $0 != 0
  ${AndIf} $0 != 1638 ; a newer version is already installed
  ${AndIf} $0 != 3010 ; installed, restart suggested
    MessageBox MB_ICONSTOP "The Visual C++ runtime could not be installed (code $0)."
    Abort
  ${EndIf}

  WriteUninstaller "$INSTDIR\uninstall.exe"
  WriteRegStr HKLM "${UNKEY}" "DisplayName" "${APPNAME} Server"
  WriteRegStr HKLM "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "${UNKEY}" "Publisher" "${APPNAME}"
  WriteRegStr HKLM "${UNKEY}" "DisplayIcon" "$INSTDIR\crescent.ico"
  WriteRegStr HKLM "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${UNKEY}" "Port" "$Port"
  WriteRegStr HKLM "${UNKEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'

  DetailPrint "Setting up the database and application (this can take a few minutes)..."
  StrCpy $7 $AdminName
  StrCpy $8 $AdminEmail
  StrCpy $9 $AdminPassword
  System::Call 'Kernel32::SetEnvironmentVariable(t "CRESCENT_ADMIN_NAME", t r7)'
  System::Call 'Kernel32::SetEnvironmentVariable(t "CRESCENT_ADMIN_EMAIL", t r8)'
  System::Call 'Kernel32::SetEnvironmentVariable(t "CRESCENT_ADMIN_PASSWORD", t r9)'
  nsExec::ExecToLog '${PS} "$INSTDIR\server-setup.ps1" -Mode install -InstallDir "$INSTDIR" -Port $Port'
  Pop $0
  System::Call 'Kernel32::SetEnvironmentVariable(t "CRESCENT_ADMIN_PASSWORD", t "")'
  ${If} $0 != "0"
    MessageBox MB_ICONSTOP "Setup could not be completed. Details are in:$\r$\n$APPDATA\CrescentLifestyle\logs\setup.log"
    Abort
  ${EndIf}

  CreateDirectory "$SMPROGRAMS\${APPNAME}"
  WriteINIStr "$SMPROGRAMS\${APPNAME}\Open ${APPNAME}.url" "InternetShortcut" "URL" "http://localhost:$Port"
  CreateShortcut "$SMPROGRAMS\${APPNAME}\Client addresses.lnk" "$INSTDIR\Client addresses.txt"
  CreateShortcut "$SMPROGRAMS\${APPNAME}\Back up database.lnk" "$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" '-NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\backup.ps1"' "$INSTDIR\crescent.ico"
SectionEnd

Function un.onInit
  SetRegView 64
  SetShellVarContext all
FunctionEnd

Section "Uninstall"
  nsExec::ExecToLog '${PS} "$INSTDIR\server-setup.ps1" -Mode uninstall -InstallDir "$INSTDIR"'
  Pop $0
  ${If} $0 != "0"
    MessageBox MB_ICONSTOP "The services could not be removed. Restart the computer and try again."
    Abort
  ${EndIf}
  RMDir /r "$INSTDIR\app"
  RMDir /r "$INSTDIR\node"
  RMDir /r "$INSTDIR\mysql"
  RMDir /r "$INSTDIR\redist"
  Delete "$INSTDIR\server-setup.ps1"
  Delete "$INSTDIR\backup.ps1"
  Delete "$INSTDIR\crescent.ico"
  Delete "$INSTDIR\Client addresses.txt"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"
  RMDir /r "$SMPROGRAMS\${APPNAME}"
  DeleteRegKey HKLM "${UNKEY}"
  MessageBox MB_ICONINFORMATION "The resort data and backups were kept in:$\r$\n$APPDATA\CrescentLifestyle" /SD IDOK
SectionEnd

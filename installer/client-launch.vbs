' Starts the Crescent client agent if it is not running, then opens the app through it.
' "client-launch.vbs /agent" only makes sure the agent is running (used at sign-in to Windows).
Option Explicit
Dim sh, fso, dir, port, url, agentOnly, text, found, tries, edge, candidates, c

Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
agentOnly = (WScript.Arguments.Count > 0)

port = "8787"
text = fso.OpenTextFile(dir & "\agent.json").ReadAll
With New RegExp
  .Pattern = """port""\s*:\s*(\d+)"
  If .Execute(text).Count > 0 Then port = .Execute(text)(0).SubMatches(0)
End With
url = "http://127.0.0.1:" & port & "/"

Function Running()
  Dim h
  On Error Resume Next
  Set h = CreateObject("MSXML2.ServerXMLHTTP.6.0")
  h.setTimeouts 1000, 1000, 1000, 1000
  h.open "GET", url & "agent/status", False
  h.send
  Running = (Err.Number = 0 And h.status = 200)
  On Error GoTo 0
End Function

If Not Running() Then
  sh.Run """" & dir & "\crescent-client.exe"" """ & dir & "\agent.cjs"" --config """ & dir & "\agent.json""", 0, False
  For tries = 1 To 25
    If Running() Then Exit For
    WScript.Sleep 300
  Next
End If

If Not agentOnly Then
  ' A window without browser toolbars (Microsoft Edge), else the default browser
  edge = ""
  candidates = Array(sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%") & "\Microsoft\Edge\Application\msedge.exe", sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\Microsoft\Edge\Application\msedge.exe")
  For Each c In candidates
    If fso.FileExists(c) Then edge = c
  Next
  If edge <> "" Then
    sh.Run """" & edge & """ --app=" & url, 1, False
  Else
    sh.Run url
  End If
End If

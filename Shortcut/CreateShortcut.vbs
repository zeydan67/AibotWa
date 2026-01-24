Set oWS = WScript.CreateObject("WScript.Shell")
sLinkFile = oWS.CurrentDirectory & "\\Autroll.lnk"
Set oLink = oWS.CreateShortcut(sLinkFile)
oLink.TargetPath = oWS.CurrentDirectory & "\\..\\Run.bat"
oLink.WorkingDirectory = oWS.CurrentDirectory & "\\.."
oLink.Save
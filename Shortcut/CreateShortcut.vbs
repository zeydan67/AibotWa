Set oFSO = CreateObject("Scripting.FileSystemObject")
sScriptDir = oFSO.GetParentFolderName(WScript.ScriptFullName)
sBaseDir = oFSO.GetParentFolderName(sScriptDir)

Set oWS = WScript.CreateObject("WScript.Shell")
sLinkFile = sBaseDir & "\\Autroll.lnk"
Set oLink = oWS.CreateShortcut(sLinkFile)
oLink.TargetPath = sBaseDir & "\\Run.bat"
oLink.WorkingDirectory = sBaseDir
oLink.Save

' Create on Desktop too
sDesktopLink = oWS.SpecialFolders("Desktop") & "\\Autroll Pro.lnk"
Set oLinkD = oWS.CreateShortcut(sDesktopLink)
oLinkD.TargetPath = sBaseDir & "\\Run.bat"
oLinkD.WorkingDirectory = sBaseDir
oLinkD.Save
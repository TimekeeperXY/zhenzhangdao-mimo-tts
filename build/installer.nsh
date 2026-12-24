!macro customInstall
  ${IfNot} ${Silent}
    ${IfNot} ${isUpdated}
      ${StdUtils.ExecShellAsUser} $0 "$INSTDIR\resources\welcome\index.html" "open" ""
    ${EndIf}
  ${EndIf}
!macroend

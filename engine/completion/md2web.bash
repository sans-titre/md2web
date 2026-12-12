# engine/completion/md2web.bash — what Tab gives after md2web, in bash: the
# commands, the options of the one typed, the argument it takes. What it says
# is engine/lib/args.js's table, which dev/test/process/completion.test.js
# holds it to. zsh's is beside it (_md2web).
#
# The package puts it in /usr/share/bash-completion/completions/, make install
# in ~/.local/share/bash-completion/completions/: bash-completion reads both by
# the command's name, the first time Tab is pressed after it.

_md2web() {
  local cur=${COMP_WORDS[COMP_CWORD]} prev=${COMP_WORDS[COMP_CWORD - 1]}
  # bash cuts --from=blank in three words.
  if [[ $cur == = ]]; then
    cur=
  elif [[ $prev == = ]]; then
    prev=${COMP_WORDS[COMP_CWORD - 2]}
  fi

  # The words typed before this one that are no option, nor an option's value:
  # the command, then its argument.
  local -a typed=()
  local i word ended=
  for ((i = 1; i < COMP_CWORD; i++)); do
    word=${COMP_WORDS[i]}
    if [[ $ended ]]; then
      typed+=("$word")
      continue
    fi
    case $word in
      --) ended=1 ;;
      --from | --port | --ftp-port | --weights)
        [[ ${COMP_WORDS[i + 1]} == = ]] && ((i++))
        ((i++))
        ;;
      -* | =) ;;
      *) typed+=("$word") ;;
    esac
  done

  COMPREPLY=()
  if [[ ! $ended ]]; then
    case $prev in
      --from)
        mapfile -t COMPREPLY < <(compgen -W "blank linden quattro" -- "$cur")
        return
        ;;
      --port | --ftp-port | --weights) return ;;
    esac
  fi

  local command=${typed[0]-} given=$((${#typed[@]} - 1))
  if [[ $command == font && ${typed[1]-} == add ]]; then
    command="font add"
    ((given--))
  fi

  local options="--json --verbose --help"
  case $command in
    "") options+=" --version" ;;
    new) options+=" --from" ;;
    check) options+=" --summary" ;;
    preview) options+=" --port --watch" ;;
    rehearse) options+=" --port --ftp-port" ;;
    send) options+=" --go" ;;
    "font add") options+=" --weights --italic --no-italic" ;;
  esac
  if [[ $cur == -* && ! $ended ]]; then
    mapfile -t COMPREPLY < <(compgen -W "$options" -- "$cur")
    return
  fi

  # A name being typed, its quote and its backslashes off: readline puts back
  # those it needs (-o filenames).
  local name=${cur#[\"\']}
  name=${name//\\/}
  case $command in
    "")
      mapfile -t COMPREPLY < <(compgen -W "new build check preview stop status rehearse send copy restore font" -- "$cur")
      ;;
    font)
      ((given == 0)) && mapfile -t COMPREPLY < <(compgen -W "add" -- "$cur")
      ;;
    new | copy)
      ((given == 0)) || return
      compopt -o filenames 2> /dev/null
      mapfile -t COMPREPLY < <(compgen -d -- "$name")
      ;;
    restore)
      ((given == 0)) || return
      compopt -o filenames 2> /dev/null
      mapfile -t COMPREPLY < <(
        compgen -d -- "$name"
        compgen -f -X '!*.zip' -- "$name"
      )
      ;;
  esac
}

complete -F _md2web md2web

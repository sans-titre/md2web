#!/usr/bin/env -S zsh -f
# dev/deb/answers.zsh — a command run in a terminal of its own, and a person
# there who answers it: `answers.zsh "md2web send" "Address" "ftp://…" …`, a
# word of each question then what is typed. Prints all the terminal showed;
# exits 1 on a question that never came. Called by test-send.sh.
zmodload zsh/zpty
zpty person "$1; print -r -- EXIT=\$?"
shift
seen=
# What the terminal shows, read until `$1` is in what came since the last answer.
until_shown() {
  local since= chunk
  for wait in {1..1200}; do
    while zpty -r -t person chunk 2> /dev/null; do since+=$chunk; done
    [[ $since == *$1* ]] && { seen+=$since; return 0; }
    sleep 0.05
  done
  print -r -- "$seen$since"
  print -r -- "✗ never asked: $1"
  exit 1
}
for question answer; do
  until_shown "$question"
  zpty -w -n person "$answer"$'\r'
done
until_shown "EXIT="
print -r -- "${seen//$'\r'/}"
zpty -d person

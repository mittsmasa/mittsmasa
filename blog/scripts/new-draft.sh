set -C
adjectives='quiet sleepy brave gentle lucky misty sunny windy fuzzy shy calm bold tiny wild hazy snowy rusty silver golden humble clever curious dusty fancy jolly lazy mellow nimble proud swift'
nouns='river forest cloud otter falcon lantern pebble meadow comet harbor maple willow ember breeze sparrow island canyon tiger panda kettle teapot violin pickle mango walnut biscuit noodle compass rocket'
pick() {
  echo "$1" | tr ' ' '\n' | awk -v seed="$2" 'BEGIN { srand(seed) } { w[NR] = $0 } END { print w[int(rand() * NR) + 1] }'
}
seed() {
  od -An -N4 -tu4 /dev/urandom | tr -d ' '
}
i=0
while :; do
  slug="$(pick "$adjectives" "$(seed)")-$(pick "$nouns" "$(seed)")"
  if [ ! -e "content/drafts/$slug.md" ] && [ ! -e "content/posts/$slug.md" ]; then
    break
  fi
  i=$((i + 1))
  if [ "$i" -ge 20 ]; then
    echo "空いている名前が見つかりませんでした" >&2
    exit 1
  fi
done
f="content/drafts/$slug.md"
printf -- '---\ntitle: \ndate: %s\n---\n\n' "$(date +%F)" > "$f" && open -a Zed "$f"

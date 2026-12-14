mkdir -p out/playtest/desktop2
STARHERMIT_RENDER_CHECK_PNG=out/playtest/desktop2 $STARHERMIT . --render-check --no-motion-blur --guest --script tests/playtest/d2.play 2>&1 | tail -40

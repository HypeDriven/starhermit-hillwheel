mkdir -p out/playtest/phone2; STARHERMIT_RENDER_CHECK_PNG=out/playtest/phone2 $STARHERMIT . --render-check --no-motion-blur --guest --script tests/playtest/phone.play 2>&1 | tail -25

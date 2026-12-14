mkdir -p out/playtest/casual3; STARHERMIT_RENDER_CHECK_PNG=out/playtest/casual3 $STARHERMIT . --render-check --no-motion-blur --guest --script tests/playtest/casual3.play 2>&1 | tail -25

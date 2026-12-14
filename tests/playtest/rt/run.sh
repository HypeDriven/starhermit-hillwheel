mkdir -p out/playtest/rt
for f in a; do STARHERMIT_RENDER_CHECK_PNG=out/playtest/rt $STARHERMIT . --render-check --no-motion-blur --guest --script tests/playtest/rt/$f.play 2>&1 | tail -5; done; ls out/playtest/rt

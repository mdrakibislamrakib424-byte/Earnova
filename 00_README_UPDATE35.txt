UPDATE 35 - 3 notun game: Tile Royale, Block Puzzle 3D, Puzzle World (Jigsaw)

KOTHAY KI RAKBEN (repo-r vitore):
  js/features.js          -> js/ folder-e (purano file replace)
  games/common.js         -> games/ folder-e (NOTUN)
  games/tile.html         -> games/ folder-e (NOTUN)
  games/blocks.html       -> games/ folder-e (NOTUN)
  games/jigsaw.html       -> games/ folder-e (NOTUN)
  sql/11_game_more.sql    -> Supabase SQL Editor-e paste kore RUN korben (repo-te rakha optional)

ORDER:
 1) Supabase > SQL Editor > 11_game_more.sql paste > Run. Result: games_ready = 5
 2) Files repo-te rakhun, tarpor Codespaces terminal-e:
      git add .
      git commit -m "update35 more games"
      git push
 3) APK abar build korun (web e GitHub Pages nijei update hobe).

NOTE:
 - Prottek game-e din-e max 25 notun level (game protyek alada).
 - AdMob approve na howa porjonto real ad dekhabe na; tokhon hint/continue-e "Ad is not available" asbe.
 - Purono kono feature/design bad jayni.

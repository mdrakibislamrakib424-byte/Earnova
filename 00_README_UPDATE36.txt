UPDATE 36 - Shob game e 1050 level, Restart e ad, notun game card

KOTHAY KI RAKBEN (repo-r vitore):
  js/features.js         -> js/ folder-e (purano file replace)
  style.css              -> repo-r main folder-e (purano file replace)
  games/common.js        -> games/ folder-e (replace)
  games/lineflow.html    -> games/ folder-e (replace)
  games/arrow.html       -> games/ folder-e (replace)
  games/tile.html        -> games/ folder-e (replace)
  games/blocks.html      -> games/ folder-e (replace)
  games/jigsaw.html      -> games/ folder-e (replace)
  sql/12_levels_1050.sql -> Supabase SQL Editor-e paste kore RUN korben (repo-te rakha optional)

ORDER:
 1) Supabase > SQL Editor > 12_levels_1050.sql paste > Run. Result: games_ready = 5
    (SQL 11 age chalano thakle abar lagbe na)
 2) 8ta file repo-te rakhun, tarpor Codespaces terminal-e:
      git add .
      git commit -m "update36 1050 levels"
      git push
 3) APK abar build korun.

GAME LOGO (pore dile): icons/ folder-e 512x512 PNG:
  game-lineflow.png  game-arrow.png  game-tile.png  game-blocks.png  game-jigsaw.png
  logo na thakle emoji dekhabe.

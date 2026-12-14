# minji-kim-portfolio

Personal portfolio site for Minji Kim. Live at [minji-kim-portfolio.vercel.app](https://minji-kim-portfolio.vercel.app).

Plain HTML and CSS, deployed on Vercel with no build step. Theme: warm cream with hand-lettered type (Gaegu + Gochi Hand from Google Fonts).

## Pages

- `/` home: hero, selected projects with animations, experience, papers, Good to know
- `/projects/` all projects, each with its own page under `/projects/<slug>/`
- `/writing/` papers and posts (linked from Projects; no longer in the top menu)
- `/about/` experience, education, honors, courses, skills, CV
- `/cafes/` cafe guide

## Updating content

All text lives at the top of `build.py`.

1. Edit the lists there (projects, writing, experience, cafes, and so on).
2. Run `python3 build.py` to regenerate every page.
3. Commit the changed files and push.

Styles are in `style.css`. Images and the CV PDF are in `photo/`.

## Live demos

Each demo shows on its project page under the numbers. Its source is `projects/<slug>/demo/body.html` + `demo.js`, pulled in by `build.py`; `/demo/` URLs just redirect to the project page.
Project animations are inline SVGs in `anims.py`.

## Cafe posts from Beli

Beli has no public feed, so cafe cards don't update on their own. To link one, add `"beli": "<your Beli post link>"` to that cafe in `build.py` and rebuild.

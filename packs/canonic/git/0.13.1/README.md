# Git permissions 0.13.1

Loose and Recommended allow `git diff --no-index --stat --no-ext-diff --no-textconv A B`
when both operands resolve to approved files. Other no-index forms still ask.

Generate with `node scripts/build-git-allow-by-default.mjs 0.13.1`.

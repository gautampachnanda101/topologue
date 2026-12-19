---
title: FAQ and troubleshooting
description: Quick answers and fixes.
---

# FAQ and troubleshooting

## Does Topologue need the internet?
No. It makes no network calls when it draws.

## Is my data sent anywhere?
No. The editor listens only on your own computer.

## Why is my view empty?
`context`, `container`, `component` and `dynamic` views need a `scope`. Without one they are empty.

## Why did my automatic views vanish?
Once you write your own views, they replace the automatic landscape and system views. Add the ones you want.

## Error messages

**`No workspace.topo found at …`** Check the folder name. It must contain `workspace.topo`.

**`Cannot resolve 'shop.database'`** An arrow points at a name that does not exist. Check the spelling and full dotted path.

**`address already in use`** Add `--port 5000`.

**`this export writes files; add --out <dir>`** The format makes several files. Add `--out`.

**`unknown format '…'`** Run `topo --help` for the names.

**`no such view`** Check the view name.

**`no view of the type this format draws`** For example `nwdiag` needs a `deployment`.

**`view '…' is too large for PNG`** The picture would be more than 40 million pixels. Export it with `--format svg` or `--format pdf`, or split the view into smaller ones.

Still stuck? Open an issue on [GitHub](https://github.com/gautampachnanda101/topologue/issues).

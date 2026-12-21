---
title: A tour of the editor
description: Look at a workspace and change it from your browser.
---

# A tour of the editor

`topo serve` opens your workspace as a page on your own computer. You see the diagrams, click around, and change things without opening a text editor.

```sh
topo serve my-shop
```

Open the address it prints, usually `http://127.0.0.1:4321/`. If 4321 is busy, add `--port 5000`.

## The three parts of the page

- **Left: everything in the workspace.** Teams, people, software, contracts and more, in groups. Type in the box to find something.
- **Middle: the diagram.** Tabs along the top switch views. With many views, press **Views** and type part of a name.
- **Right: the inspector.** Four tabs: **Details**, **Edit**, **Changes** and **Problems**.

## Look around

Click a box. The inspector shows what it is, who owns it, what it connects to, what uses it, and which flows it appears in. Press **Zoom to it** to fill the view with the box. Press **Clear** to go back.

For an API, the **Details** tab reads like a reference page. Click an operation to see its parameters, request and responses.

## Make a new workspace

Open a folder of workspaces (run `topo serve` with no workspace, or give it a folder). Press **New workspace** beside the **Workspace** menu, give it a folder name and a title, and press **Create**. Topologue writes a small starter workspace and opens it, and you can change it from there. In an empty folder the page shows the same form on its own.

## Change something

The **Edit** tab explains itself. It opens with a short guide to the four steps below, each form has a sentence saying what it does, and once you choose something it suggests what you could do with that kind of thing. Fields show an example, such as `checkout` for an identifier.

1. Click a box or an item in the list.
2. Open **Edit** and choose a form: rename it, change its description, add something inside it, connect it, set a property, or remove it.
3. Press the form's button. The change joins the **Changes** list. Make as many as you like.
4. Check **Changes**. It shows exactly which lines change, in green and red, and any problem the change would cause.
5. Press **Save to files**.

Saved the wrong thing? Press **Undo last save**. You can press it again to go back further, up to your last 50 saves, and **Redo** brings a save back.

## Add a diagram

Open **Edit** and use **Add a diagram**. Pick the type, give it a name, and say what it is about. It writes a view into your files like any other change.

## Move a box

Drag a box to put it where you want it. On a touch screen, tap it to choose it, then drag. From the keyboard, focus a box and press **Shift** with an arrow key. Topologue keeps the place in a file called `topo.layout.json` beside your `workspace.topo`, and every export that draws the diagram uses it. The lines joined to the box follow it while you drag, and the page redraws them fully when you let go. Press **Auto-arrange this diagram** in the **Edit** tab to put the diagram you are looking at back to automatic placement, and **Undo last save** to take a move back. The language reference describes the file.

## Add a rule or record a decision

Open **Edit** and use **Add a rule** to write a check your workspace must keep passing: name it, say in a sentence what it checks, choose **deny relationship** or **require element**, write the condition (for example `target.kind == datastore`) and choose how serious a breach is. Use **Record a decision** to link a Markdown decision file to the parts of the workspace it affects. Neither needs anything to be chosen first, and both go into the list of changes like any other.

## Safe by design

- The page is only reachable from your own computer.
- Every change needs a key that only the page knows.
- Topologue refuses a change that would break the workspace, and tells you why.
- Save writes real files. Serve a copy while you learn: `topo examples --out playground` writes one, and `topo serve playground` opens it with a **Workspace** menu in the header to switch between every example.

> **What the editor cannot do yet**
>
> The editor does not change OpenAPI or AsyncAPI files either, by design: edit them in your own tool, and the page notices the saved file, loads it again and redraws within a couple of seconds. Undo remembers your last 50 saves, and only while the server runs. The editor has been tested with scripted browser checks, and we want to hear what breaks when a person uses it.

The full list of keys and gestures is in the [user guide](../user-guide.md#explore-the-interactive-page).

---
name: review-compliance
description: Read the Compliance picture of a Topologue workspace, say for each system, team and organisation whether it is red, amber or green and why, and name the smallest change that would improve it. Use when asked about compliance, risk, supply chain or cryptography status, what is blocking a release, or which team has the most to fix.
---

# Review the compliance of a workspace

The program works out the colour. Your job is to read it, explain it with its evidence and propose a fix. Never decide a colour yourself and never write a status by hand: there is no such thing in Topologue.

## 0. Match the program

The language and the commands change between versions. Read them from the program you will run, not from a copy.

```sh
topo --version
topo language
```

Use `topo`. If it is not on the PATH, say so and stop: do not install it and do not try another way to run it. Tell the person how to install it themselves: `brew install gautampachnanda101/tap/topo` (macOS and Linux), `scoop install topo` on Windows (after `scoop bucket add gautampachnanda101 https://github.com/gautampachnanda101/scoop-bucket`), or `npm install --global @gpachnanda/topologue`. However it was installed, the command is the same. If this skill is older or newer than the program, `topo agent check` says so, and `topo agent install` brings the skills up to date.

## Ground rules

- **The colour is the program's.** If you disagree with it, say so and say why, but report what the program says.
- **Every red and amber has a reason.** Report the part, the rule or the data, and the bill it came from. A status with no reason is a bug: report it.
- **Grey is not green.** "Not checked" means no rule applies and nothing was read. Say that nobody has looked, not that it passed.
- **Do not weaken a rule or delete an owner to make a colour change.**

## 1. Get the picture and the table

```sh
topo check <workspace>
topo export <workspace> --format markdown --out compliance
```

Open `compliance/architecture.md`. Under the heading **Compliance** there are two tables: each system, team, pod and organisation with its status and why, and the data behind each rating, one row for each part a bill described. Use `topo serve <workspace>` and the **Compliance** view if the person wants to click through.

## 2. What the colours mean

| Colour | When |
| --- | --- |
| Red | a rule with severity `error` is broken, or a part is tagged `weak-crypto`, or a part has a high or critical vulnerability |
| Amber | a rule with severity `warning` is broken, or a part has a medium or low vulnerability, or the system has no owner |
| Green | something was checked and nothing is wrong |
| Grey | nothing was checked |

The worst part decides the colour of the whole. A team or organisation is as bad as the worst system it owns.

## 3. Explain it

Start with the worst. For each red or amber system say, in this order: the owner, the part, what is wrong, and the rule or bill that says so. Then say what would change it, using one of these:

- **Upgrade or replace the part**, then import the bill again with `topo import` (the `import-bills` skill).
- **Add an owner**, with `owner <team>` on the system.
- **Change the rule**, only if the person says the rule is wrong, and say what that lets through.
- **Add a rule or a bill**, if the system is grey, so that something is checked.

## 4. Report

Give a short list: the counts (for example 1 red, 1 amber, 3 green), each red and amber with its reason, and what you did not know: dates are never read, so an expired certificate is not red unless a rule over a tag says so. Say which systems are grey. Do not change any file unless you were asked to.

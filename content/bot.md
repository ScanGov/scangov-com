---
layout: layouts/default-plain
date: 2026-07-18
modified: 2026-12-28
author: ScanGov
title: ScanGovBot
description: "Information about ScanGov's web crawler for site owners and administrators."
---

## About

ScanGovBot is the {% term "crawler", "web crawler" %} that [ScanGov](https://scangov.org) runs. It visits websites to check how well they meet standards for accessibility, {% term "botability" %}, security, and usability. Site owners use the results to see how their sites perform.

## User-agent

When ScanGovBot visits your site, you'll see this user-agent string in your server logs:

`Mozilla/5.0 (compatible; ScanGovBot/1.0; +https://scangov.com/bot)`

Lighthouse checks show up as:

`Mozilla/5.0 (compatible; ScanGovBot/1.0; +https://scangov.com/bot) Lighthouse`

## Behavior

- HTTP method: GET requests only
- {% term "robots-txt" %}: ScanGovBot follows the rules in robots.txt for both `User-agent: ScanGovBot` and `User-agent: *`
- Speed: one page at a time per domain. Domain checks run at most once a day.
- Read only: ScanGovBot only reads pages. It does not fill in forms, make accounts, or change content.
- No sign-in: ScanGovBot does not try to reach pages that need a sign-in.

## Scanning frequency

- Page checks: we check each page on a schedule. More important pages get checked more often.
- Domain checks: once a day per domain (robots.txt, {% term "sitemap" %}, security.txt, {% term "structured-data", "schema markup" %})

## IP addresses

To let our crawler through a firewall, use this IP address with our user-agent string. ScanGovBot visits come from:

`44.236.34.143`

## What we check

ScanGovBot checks:

- Accessibility: Web Content Accessibility Guidelines (WCAG) rules, using Lighthouse
- Botability: whether robots.txt works, whether there is a sitemap, and whether bots can read the pages
- Security: HTTPS, HTTP Strict Transport Security (HSTS), a content security policy (CSP), security.txt, X-Content-Type-Options
- Usability: speed, how pages work on phones, and the tags that set how a page looks when people share it
- Readability: the {% term "reading-level" %} of the page text

## Blocking ScanGovBot

To block ScanGovBot from crawling your site, add the following to your robots.txt:

```
User-agent: ScanGovBot
Disallow: /
```

## Contact

Questions about ScanGovBot, or a problem to report? [Contact us](/contact).

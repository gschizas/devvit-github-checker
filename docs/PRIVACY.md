# Privacy Policy

_Last updated: 2026-12-07_

This policy describes how **github-checker** (the "App"), a Reddit Devvit moderation tool, handles data.

## 1. Data the App processes

When a new post is submitted in a subreddit where the App is installed, the App reads:

- the post ID, title, link URL, flair and author name, as provided by Reddit's Devvit platform;
- whether the author is a moderator of the subreddit.

The App does not collect data from users outside of Reddit, and it does not use cookies, analytics or advertising.

## 2. Data sent to GitHub

For posts that link to a GitHub repository, the App sends requests to `api.github.com` containing only the repository owner and name taken from the link. It reads public repository information (stars, creation date, commit count, archived and fork status, and the repository file list). No Reddit usernames or other personal data are sent to GitHub.

If the moderators configure a GitHub token or a GitHub App, the App sends it as authentication with those requests. Without one, requests are unauthenticated and GitHub sees the IP address of the Reddit platform's servers.

## 3. Data stored

The App stores the following in Devvit's Redis storage, scoped to the installation:

- cached GitHub repository information, for about 6 hours;
- markers that record a post has already been checked (about 7 days) or filtered because of AI-related files (about 30 days). These are keyed by post ID;
- a temporary GitHub rate-limit pause marker and, in GitHub App mode, a short-lived installation token.

GitHub credentials entered by moderators are stored as Devvit secrets and are not visible to the developer in plain text or to other installations.

## 4. Messages sent

When a post is removed and the moderators have enabled notifications, the App sends a modmail message to the post's author, with text configured by the moderators. The message does not state the specific limits that were applied.

## 5. Sharing and retention

The App does not sell or share personal data. Data is shared only with Reddit (the hosting platform) and GitHub as described above. Cached data expires automatically within the periods listed. Uninstalling the App removes its stored data in accordance with Devvit's platform behavior.

## 6. Your rights

Posts and accounts are managed by Reddit; see the [Reddit Privacy Policy](https://www.reddit.com/policies/privacy-policy). For questions or requests about data handled by this App, contact the developer below.

## 7. Changes

This policy may be updated. The "Last updated" date shows the latest revision.

## 8. Contact

**u/gschizas on Reddit**

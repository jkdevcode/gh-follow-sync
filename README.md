# GitHub Follow Sync

This script helps you manage your GitHub following list by unfollowing users who don't follow you back.

## Setup

1. Clone the repository.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create a `.env` file in the root directory based on `.env.example`:
   ```
   GITHUB_TOKEN=YOUR_GITHUB_PERSONAL_ACCESS_TOKEN
   GITHUB_USERNAME=YOUR_GITHUB_USERNAME
   ```
   (Make sure your Personal Access Token has `user:follow` scope to unfollow users).

## Configuration

Edit `src/config.js` to set your whitelist and randomized delay range.

```js
const config = {
  whitelist: ['example-user'],
  minDelayMs: 2000,
  maxDelayMs: 5000,
};
```

`minDelayMs` and `maxDelayMs` control the random wait time between each unfollow request.

## Usage

### Flags

- `--dry-run`: simulate the unfollow plan without making changes.
- `--execute`: perform the unfollow requests after confirmation.
- `--limit=<number>`: only execute the first `N` users from the generated unfollow list.
- `--check-user=<username>`: check the relationship between your account and a specific GitHub user.

### Examples

- **Dry Run (simulates unfollows without actually doing them):**
  ```bash
  npm run dry-run
  ```
- **Dry Run with a limit preview:**
  ```bash
  node src/index.js --dry-run --limit=25
  ```
- **Execute with a safer batch size:**
  ```bash
  npm run execute -- --limit=50
  ```
- **Execute all planned unfollows:**
  ```bash
  node src/index.js --execute
  ```
- **Execute a specific batch directly:**
  ```bash
  node src/index.js --execute --limit=100
  ```
- **Check a single GitHub relationship:**
  ```bash
  node src/index.js --check-user=torvalds
  ```

If `--check-user` is present, it takes precedence and ignores `--dry-run`, `--execute`, and `--limit`.

## Relationship Check Mode

`--check-user=<username>` prints:

- whether you follow the target user
- whether the target user follows you
- whether the connection is mutual

Username matching is case-insensitive. If the user does not exist on GitHub, the script prints `User not found on GitHub.` and exits without running any unfollow logic.

## Execute Safety

- Every execute run still requires the standard confirmation prompt.
- If `--limit` is not provided, the script warns that all planned unfollows will run and requires an extra typed confirmation.
- If `--limit` is greater than `200`, the script shows an additional warning and requires an extra typed confirmation.
- Users in `whitelist` are never unfollowed.
- Pagination remains enabled for both following and follower lookups.

## Dry Run Output

- Shows the total users analyzed.
- Shows how many users are protected by the whitelist.
- Shows how many users would be skipped because of `--limit`.
- Shows the effective execution count when `--limit` is present.

## Logs

Every `--execute` run writes a timestamped JSON log file to `logs/`.

Each log includes:

- `executionDate`
- `totalAnalyzed`
- `totalUnfollowed`
- `protectedUsers`
- `skippedUsers`
- `failedUnfollows`

## Safety Recommendations

- Run `--dry-run` before every execute run.
- Start with a small limit such as `--limit=25` or `--limit=50`.
- Keep `minDelayMs` and `maxDelayMs` conservative to reduce rate-limit risk.
- Review the generated log file after an execute run.

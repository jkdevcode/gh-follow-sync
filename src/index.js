import chalk from 'chalk';
import { loadEnv, parseCheckUserArg, parseLimitArg, validateDelayConfig, getRandomDelay, sleep, writeExecutionLog } from './utils.js';
import { doesUserExist, getFollowing, getFollowers, unfollowUser } from './github.js';
import config from './config.js';
import readline from 'readline';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const askQuestion = (query) => new Promise(resolve => rl.question(query, answer => resolve(answer.trim())));

const formatProgress = (current, total) => {
  const percentage = total === 0 ? '100.00' : ((current / total) * 100).toFixed(2);
  const remaining = Math.max(total - current, 0);

  return `[${current}/${total}] ${percentage}% | Remaining: ${remaining}`;
};

const printUserList = (title, users, formatter, maxToShow = 50) => {
  if (users.length === 0) {
    return;
  }

  console.log(formatter(`\n${title}`));

  // Avoid flooding the terminal when the unfollow list is large.
  users.slice(0, maxToShow).forEach(user => console.log(formatter(`- ${user}`)));

  if (users.length > maxToShow) {
    console.log(formatter(`... and ${users.length - maxToShow} more`));
  }
};

const formatRelationshipValue = (value) => {
  return value ? chalk.green('YES') : chalk.red('NO');
};

const runCheckUserMode = async (targetUsername, githubUsername, githubToken) => {
  console.log(chalk.cyan('\n================================'));
  console.log(chalk.cyan('GitHub Relationship Status'));
  console.log(chalk.cyan('================================'));

  console.log(`\nTarget User: ${targetUsername}`);

  const userExists = await doesUserExist(targetUsername, githubToken);

  if (!userExists) {
    console.log(chalk.red('\nUser not found on GitHub.'));
    return;
  }

  const following = await getFollowing(githubUsername, githubToken, { silent: true });
  const followers = await getFollowers(githubUsername, githubToken, { silent: true });
  const normalizedTargetUsername = targetUsername.toLowerCase();
  const followingSet = new Set(following.map(user => user.toLowerCase()));
  const followersSet = new Set(followers.map(user => user.toLowerCase()));
  const youFollowThem = followingSet.has(normalizedTargetUsername);
  const theyFollowYou = followersSet.has(normalizedTargetUsername);
  const mutualConnection = youFollowThem && theyFollowYou;

  console.log(`\n- You follow them: ${formatRelationshipValue(youFollowThem)}`);
  console.log(`- They follow you: ${formatRelationshipValue(theyFollowYou)}`);
  console.log(`- Mutual connection: ${formatRelationshipValue(mutualConnection)}`);
};

const main = async () => {
  const args = process.argv.slice(2);
  const checkUser = parseCheckUserArg(args);
  const isDryRun = args.includes('--dry-run');
  const isExecute = args.includes('--execute');
  const limit = parseLimitArg(args);

  if (!checkUser && !isDryRun && !isExecute) {
    console.error(chalk.red('Usage: node src/index.js [--dry-run | --execute] [--limit=<number>] [--check-user=<username>]'));
    process.exit(1);
  }

  try {
    validateDelayConfig(config);

    const { githubToken, githubUsername } = loadEnv();

    if (checkUser) {
      await runCheckUserMode(checkUser, githubUsername, githubToken);
      return;
    }

    console.log(chalk.cyan(`\n--- GitHub Follow Sync Started (${isDryRun ? 'Dry Run' : 'Execute Mode'}) ---\n`));

    const following = await getFollowing(githubUsername, githubToken);
    const followers = await getFollowers(githubUsername, githubToken);

    const followersSet = new Set(followers);
    const whitelistSet = new Set(config.whitelist);

    const plannedUnfollows = [];
    const protectedByWhitelist = [];

    for (const user of following) {
      if (!followersSet.has(user)) {
        if (whitelistSet.has(user)) {
          protectedByWhitelist.push(user);
        } else {
          plannedUnfollows.push(user);
        }
      }
    }

    const effectiveExecutionCount = limit === null
      ? plannedUnfollows.length
      : Math.min(limit, plannedUnfollows.length);
    const usersToExecute = plannedUnfollows.slice(0, effectiveExecutionCount);
    const skippedUsers = plannedUnfollows.slice(effectiveExecutionCount);

    console.log(chalk.cyan('\n--- Summary ---'));
    console.log(chalk.cyan(`Total users you follow: ${following.length}`));
    console.log(chalk.cyan(`Total users following you: ${followers.length}`));
    console.log(chalk.cyan(`Users eligible for unfollow before limit: ${plannedUnfollows.length}`));
    console.log(chalk.cyan(`Users selected for execution: ${usersToExecute.length}`));
    console.log(chalk.yellow(`Users protected by whitelist: ${protectedByWhitelist.length}`));
    console.log(chalk.yellow(`Users skipped by limit: ${skippedUsers.length}`));

    if (protectedByWhitelist.length > 0) {
      console.log(chalk.yellow(`Protected users: ${protectedByWhitelist.join(', ')}`));
    }

    if (limit !== null) {
      console.log(chalk.cyan(`Effective execution count with --limit=${limit}: ${usersToExecute.length}`));
    } else {
      console.log(chalk.yellow(`No --limit provided. Execute mode will run all ${usersToExecute.length} planned unfollows.`));
    }

    if (plannedUnfollows.length === 0) {
      console.log(chalk.cyan('No users to unfollow. Exiting.'));
      return;
    }

    printUserList('Users that WILL BE unfollowed:', usersToExecute, chalk.cyan);
    printUserList('Users skipped because of the limit:', skippedUsers, chalk.yellow);

    if (isDryRun) {
      if (limit === null) {
        console.log(chalk.yellow('\nDry run warning: without --limit, execute mode would unfollow all planned users.'));
      }

      console.log(chalk.cyan('\nThis was a dry run. No users were unfollowed.'));
      return;
    }

    const answer = await askQuestion(chalk.cyan('\nDo you want to proceed with unfollowing these users? (yes/no): '));

    if (answer.toLowerCase() !== 'yes') {
      console.log(chalk.yellow('Operation cancelled by user. Exiting.'));
      return;
    }

    if (limit === null) {
      console.log(chalk.yellow(`\nWarning: no --limit was provided, so all ${usersToExecute.length} planned unfollows will run.`));
      const allConfirmation = await askQuestion(chalk.yellow('Type UNFOLLOW ALL to continue: '));

      if (allConfirmation !== 'UNFOLLOW ALL') {
        console.log(chalk.yellow('Operation cancelled by user. Exiting.'));
        return;
      }
    }

    if (limit !== null && limit > 200) {
      console.log(chalk.yellow(`\nWarning: requested --limit=${limit}, which is above the 200-user safety threshold.`));
      const highLimitConfirmation = await askQuestion(chalk.yellow(`Type UNFOLLOW ${limit} to continue: `));

      if (highLimitConfirmation !== `UNFOLLOW ${limit}`) {
        console.log(chalk.yellow('Operation cancelled by user. Exiting.'));
        return;
      }
    }

    console.log(chalk.cyan('\n--- Executing Unfollows ---'));
    let unfollowedCount = 0;
    let interruptedReason = null;
    const failedUnfollows = [];

    for (const [index, userToUnfollow] of usersToExecute.entries()) {
      const progressLabel = formatProgress(index + 1, usersToExecute.length);
      const result = await unfollowUser(userToUnfollow, githubToken);

      if (result.success) {
        unfollowedCount++;
        console.log(chalk.green(`${progressLabel} Unfollowed: ${userToUnfollow}`));
      } else {
        failedUnfollows.push({ username: userToUnfollow, error: result.errorMessage });
        console.log(chalk.red(`${progressLabel} Failed: ${userToUnfollow} (${result.errorMessage})`));

        if (result.shouldStop) {
          interruptedReason = result.errorMessage;
          break;
        }
      }

      if (index < usersToExecute.length - 1) {
        const delayMs = getRandomDelay(config.minDelayMs, config.maxDelayMs);
        console.log(chalk.cyan(`${progressLabel} Waiting ${delayMs}ms before next request...`));
        await sleep(delayMs);
      }
    }

    const executionDate = new Date().toISOString();
    const logFilePath = await writeExecutionLog({
      executionDate,
      totalAnalyzed: following.length,
      totalUnfollowed: unfollowedCount,
      protectedUsers: protectedByWhitelist,
      skippedUsers,
      failedUnfollows,
      effectiveExecutionCount: usersToExecute.length,
      requestedLimit: limit,
      delayRange: {
        minDelayMs: config.minDelayMs,
        maxDelayMs: config.maxDelayMs,
      },
      interruptedReason,
    });

    if (interruptedReason) {
      console.log(chalk.red(`Execution stopped early: ${interruptedReason}`));
    }

    console.log(chalk.cyan('\n--- Final Summary ---'));
    console.log(chalk.cyan(`Total users you follow: ${following.length}`));
    console.log(chalk.cyan(`Total users following you: ${followers.length}`));
    console.log(chalk.green(`Users unfollowed: ${unfollowedCount}`));
    console.log(chalk.yellow(`Users protected by whitelist: ${protectedByWhitelist.length}`));
    console.log(chalk.yellow(`Users skipped by limit: ${skippedUsers.length}`));
    console.log(chalk.red(`Failed unfollows: ${failedUnfollows.length}`));
    console.log(chalk.cyan(`Execution log written to: ${logFilePath}`));
    console.log(chalk.cyan('\n--- GitHub Follow Sync Finished ---'));

  } catch (error) {
    console.error(chalk.red(`\nAn unexpected error occurred: ${error.message}`));
  } finally {
    rl.close();
  }
};

main();

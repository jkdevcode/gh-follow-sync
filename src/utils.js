import dotenv from 'dotenv';
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';

export const loadEnv = () => {
  dotenv.config();

  const githubToken = process.env.GITHUB_TOKEN;
  const githubUsername = process.env.GITHUB_USERNAME;

  if (!githubToken || !githubUsername) {
    console.error('Error: GITHUB_TOKEN and GITHUB_USERNAME must be set in the .env file.');
    process.exit(1);
  }

  return { githubToken, githubUsername };
};

export const sleep = (ms) => {
  return new Promise(resolve => setTimeout(resolve, ms));
};

export const parseLimitArg = (args) => {
  const limitArg = args.find(arg => arg.startsWith('--limit='));

  if (!limitArg) {
    return null;
  }

  const rawValue = limitArg.slice('--limit='.length).trim();
  const isValidInteger = /^\d+$/.test(rawValue);
  const parsedLimit = Number.parseInt(rawValue, 10);

  if (!rawValue || !isValidInteger || !Number.isInteger(parsedLimit) || parsedLimit <= 0) {
    console.error('Error: --limit must be a positive integer. Example: --limit=100');
    process.exit(1);
  }

  return parsedLimit;
};

export const parseCheckUserArg = (args) => {
  const checkUserArg = args.find(arg => arg.startsWith('--check-user='));

  if (!checkUserArg) {
    return null;
  }

  const username = checkUserArg.slice('--check-user='.length).trim();

  if (!username) {
    console.error('Error: --check-user must include a GitHub username. Example: --check-user=torvalds');
    process.exit(1);
  }

  return username;
};

export const validateDelayConfig = ({ minDelayMs, maxDelayMs }) => {
  const valuesAreIntegers = Number.isInteger(minDelayMs) && Number.isInteger(maxDelayMs);

  if (!valuesAreIntegers || minDelayMs < 0 || maxDelayMs < 0 || minDelayMs > maxDelayMs) {
    console.error('Error: src/config.js must define valid integer delay values where 0 <= minDelayMs <= maxDelayMs.');
    process.exit(1);
  }
};

export const getRandomDelay = (minDelayMs, maxDelayMs) => {
  if (minDelayMs === maxDelayMs) {
    return minDelayMs;
  }

  return Math.floor(Math.random() * (maxDelayMs - minDelayMs + 1)) + minDelayMs;
};

const formatTimestamp = (date) => {
  const parts = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
    String(date.getHours()).padStart(2, '0'),
    String(date.getMinutes()).padStart(2, '0'),
    String(date.getSeconds()).padStart(2, '0'),
    String(date.getMilliseconds()).padStart(3, '0'),
  ];

  return `${parts[0]}${parts[1]}${parts[2]}-${parts[3]}${parts[4]}${parts[5]}-${parts[6]}`;
};

export const writeExecutionLog = async (logData) => {
  const logsDir = path.join(process.cwd(), 'logs');
  const timestamp = formatTimestamp(new Date());
  const logFilePath = path.join(logsDir, `unfollow-run-${timestamp}.json`);

  await mkdir(logsDir, { recursive: true });
  await writeFile(logFilePath, `${JSON.stringify(logData, null, 2)}\n`, 'utf8');

  return logFilePath;
};

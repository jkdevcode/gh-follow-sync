import axios from 'axios';

const GITHUB_API_BASE = 'https://api.github.com';

const getRateLimitMessage = (error) => {
  if (error.response && error.response.status === 403 && error.response.headers['x-ratelimit-remaining'] === '0') {
    const resetTime = new Date(parseInt(error.response.headers['x-ratelimit-reset'], 10) * 1000);
    return `Rate limit exceeded. Resets at ${resetTime}. Please wait.`;
  }

  return null;
};

const createAxiosInstance = (token) => {
  return axios.create({
    baseURL: GITHUB_API_BASE,
    headers: {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github.v3+json',
    },
  });
};

const fetchPaginatedData = async (url, token, type) => {
  const axiosInstance = createAxiosInstance(token);
  let allData = [];
  let nextUrl = url;

  while (nextUrl) {
    try {
      const response = await axiosInstance.get(nextUrl);
      allData = allData.concat(response.data.map(item => item.login));

      const linkHeader = response.headers.link;
      nextUrl = null;

      if (linkHeader) {
        const links = linkHeader.split(', ');
        const nextLink = links.find(link => link.includes('rel="next"'));
        if (nextLink) {
          nextUrl = nextLink.substring(nextLink.indexOf('<') + 1, nextLink.indexOf('>'));
        }
      }
    } catch (error) {
      const rateLimitMessage = getRateLimitMessage(error);

      if (rateLimitMessage) {
        throw new Error(rateLimitMessage);
      }

      console.error(`Error fetching ${type} from ${nextUrl || url}:`, error.message);
      throw error;
    }
  }
  return allData;
};

export const getFollowing = async (username, token, options = {}) => {
  if (!options.silent) {
    console.log(`Fetching users ${username} is following...`);
  }

  return fetchPaginatedData(`/users/${username}/following`, token, 'following');
};

export const getFollowers = async (username, token, options = {}) => {
  if (!options.silent) {
    console.log(`Fetching users that follow ${username}...`);
  }

  return fetchPaginatedData(`/users/${username}/followers`, token, 'followers');
};

export const doesUserExist = async (username, token) => {
  const axiosInstance = createAxiosInstance(token);

  try {
    await axiosInstance.get(`/users/${username}`);
    return true;
  } catch (error) {
    if (error.response && error.response.status === 404) {
      return false;
    }

    const rateLimitMessage = getRateLimitMessage(error);

    if (rateLimitMessage) {
      throw new Error(rateLimitMessage);
    }

    throw error;
  }
};

export const unfollowUser = async (usernameToUnfollow, token) => {
  const axiosInstance = createAxiosInstance(token);

  try {
    await axiosInstance.delete(`/user/following/${usernameToUnfollow}`);

    return { success: true, errorMessage: null, shouldStop: false };
  } catch (error) {
    const rateLimitMessage = getRateLimitMessage(error);

    if (rateLimitMessage) {
      return { success: false, errorMessage: rateLimitMessage, shouldStop: true };
    }

    return { success: false, errorMessage: error.message, shouldStop: false };
  }
};

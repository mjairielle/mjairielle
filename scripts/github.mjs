const GRAPHQL_URL = 'https://api.github.com/graphql';

const PROFILE_QUERY = `
query {
  viewer {
    id
    login
    name
    bio
    location
    company
    websiteUrl
    createdAt
    followers { totalCount }
    repositories(ownerAffiliations: OWNER, isFork: false) { totalCount }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            weekday
          }
        }
      }
    }
    pinnedItems(first: 4, types: REPOSITORY) {
      nodes {
        ... on Repository {
          name
          description
          stargazerCount
          isPrivate
          primaryLanguage { name color }
        }
      }
    }
    recentPublicRepos: repositories(
      ownerAffiliations: OWNER
      isFork: false
      privacy: PUBLIC
      first: 4
      orderBy: { field: PUSHED_AT, direction: DESC }
    ) {
      nodes {
        name
        description
        stargazerCount
        isPrivate
        primaryLanguage { name color }
      }
    }
  }
}`;

const REPOS_LANGUAGES_QUERY = `
query($cursor: String) {
  viewer {
    repositories(ownerAffiliations: OWNER, isFork: false, first: 100, after: $cursor, orderBy: { field: PUSHED_AT, direction: DESC }) {
      nodes {
        languages(first: 20, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
}`;

const REPOS_FULL_QUERY = `
query($cursor: String, $viewerId: ID!) {
  viewer {
    repositories(ownerAffiliations: OWNER, isFork: false, first: 100, after: $cursor, orderBy: { field: PUSHED_AT, direction: DESC }) {
      nodes {
        stargazerCount
        languages(first: 20, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
        defaultBranchRef {
          target {
            ... on Commit {
              history(first: 20, author: { id: $viewerId }) {
                nodes {
                  committedDate
                }
              }
            }
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
}`;

export async function graphql(token, query, variables = {}) {
  const res = await fetch(GRAPHQL_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'mjairielle-profile-widgets',
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    throw new Error(`GitHub GraphQL request failed with HTTP ${res.status}`);
  }

  const json = await res.json();
  if (Array.isArray(json.errors) && json.errors.length > 0) {
    const msg = json.errors.map((e) => e.message).filter(Boolean).join('; ') || 'Unknown GraphQL error';
    throw new Error(`GitHub GraphQL error: ${msg}`);
  }

  if (!json.data) {
    throw new Error('Unexpected GitHub GraphQL response: missing data');
  }

  return json.data;
}

export async function fetchProfileData(token) {
  const data = await graphql(token, PROFILE_QUERY);
  if (!data.viewer) {
    throw new Error('Unexpected GitHub GraphQL response: missing viewer');
  }
  return data.viewer;
}

export async function fetchOwnedReposData(token, viewerId = null) {
  // shortcut: fetches top 20 languages per repo; paginate repo.languages if a repo exceeds 20
  // shortcut: samples up to 20 recent default-branch commits per repo; query all branches if fuller history is needed
  const repos = [];
  let cursor = null;
  const query = viewerId ? REPOS_FULL_QUERY : REPOS_LANGUAGES_QUERY;

  while (true) {
    const variables = viewerId ? { cursor, viewerId } : { cursor };
    const data = await graphql(token, query, variables);
    const connection = data.viewer?.repositories;
    if (!connection) {
      throw new Error('Unexpected GitHub GraphQL response: missing viewer.repositories');
    }

    if (Array.isArray(connection.nodes)) {
      repos.push(...connection.nodes);
    }

    const { hasNextPage, endCursor } = connection.pageInfo ?? {};
    if (!hasNextPage || !endCursor) break;
    cursor = endCursor;
  }

  return repos;
}

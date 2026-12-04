const config = {
  ANILIST: {
    URI: "https://graphql.anilist.co",
    TIMEOUT_MS: 15_000,
    RETRY_COUNT: 3,
    RETRY_DELAY_MS: 700,
  },
  ANI_ZIP: {
    URI: "https://api.ani.zip/mappings",
    TIMEOUT_MS: 15_000,
  },
  MEWCDN: {
    URI: "https://mapper.mewcdn.online/api/mal",
    TIMEOUT_MS: 12_000,
  },
  CACHE_TTL: {
    HOMEPAGE_MS: 12 * 60 * 60 * 1000,
    GENRE_MS: 60 * 60 * 1000,
    LATEST_UPDATED_MS: 5 * 60 * 1000,
    ANIME_DETAIL_MS: 30 * 60 * 1000,
    EPISODES_MS: 60 * 60 * 1000,
  },
  // External community & social links shown in the navigation drawer
  SOCIAL_LINKS: {
    DISCORD: "https://discord.com/invite/6DhssCN2Ph",
    INSTAGRAM: "https://instagram.com/animekun.gg",
  },
} as const;

export default config;

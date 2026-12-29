module.exports = {
  apps: [{
    name: "financial-assistant",
    script: "dist/index.cjs",
    env: {
      NODE_ENV: "production",
    },
  }],
};

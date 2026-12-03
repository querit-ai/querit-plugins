'use strict';

const zapier = require('zapier-platform-core');
const authentication = require('./authentication');
const { addBearerAuthorization } = require('./lib/querit');
const webSearch = require('./searches/web-search');
const fetchContent = require('./actions/fetch-content');
const searchWeb = require('./actions/search-web');

module.exports = {
  version: require('./package.json').version,
  platformVersion: zapier.version,
  authentication,
  beforeRequest: [addBearerAuthorization],
  afterResponse: [],
  triggers: {},
  searches: {
    [webSearch.key]: webSearch,
  },
  creates: {
    [fetchContent.key]: fetchContent,
    [searchWeb.key]: searchWeb,
  },
  resources: {},
};

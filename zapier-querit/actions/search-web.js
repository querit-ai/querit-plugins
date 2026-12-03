'use strict';

const { searchQueritWithMetadata } = require('../lib/querit');
const { readSearchInput } = require('../lib/search-input');
const { operation } = require('../searches/web-search');

const requestFields = new Set(['query', 'search_id', 'took', 'cost']);

module.exports = {
  key: 'search_web',
  noun: 'Web Search',
  display: {
    label: 'Search the Web With Metadata',
    description: 'Searches the web and returns request details even when there are no results.',
  },
  operation: {
    cleanInputData: operation.cleanInputData,
    inputFields: operation.inputFields,
    perform: async (z, bundle) => searchQueritWithMetadata(z, bundle, readSearchInput(z, bundle)),
    sample: {
      query: operation.sample.query,
      search_id: operation.sample.search_id,
      took: operation.sample.took,
      cost: operation.sample.cost,
      results: [operation.sample],
    },
    outputFields: [
      ...operation.outputFields.filter(({ key }) => requestFields.has(key)),
      ...operation.outputFields.map((field) => ({ ...field, key: `results[]${field.key}` })),
    ],
  },
};

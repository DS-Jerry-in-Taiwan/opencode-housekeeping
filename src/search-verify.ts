import { SupermemoryAdapter } from './bridge/supermemory-adapter.js';

async function test() {
  const adapter = new SupermemoryAdapter({ containerTag: 'housekeeping-test' });
  
  console.log('Waiting for indexing...');
  await new Promise(r => setTimeout(r, 5000));
  
  console.log('Searching for "Phase 1"...');
  const results = await adapter.search({ query: 'Phase 1' });
  
  if (results.length > 0) {
    console.log('✅ Search found', results.length, 'memories');
    results.forEach((r, i) => {
      console.log(`  [${i+1}] ID: ${r.id}, Content: ${r.content.substring(0, 50)}...`);
    });
  } else {
    console.log('⚠️ No results found (indexing may take longer or content not stored with correct metadata)');
    console.log('Note: Supermemory add() is async, content takes time to index');
  }
}

test().catch(console.error);

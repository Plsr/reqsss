import React, { useState } from 'react';

const App = () => {
  const [url, setUrl] = useState('');
  const [response, setResponse] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const sendGetRequest = async () => {
    if (!url.trim()) {
      setError('URL is required');
      setResponse('');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const bodyText = await window.reqsssApi.get(url.trim());

      try {
        const parsed = JSON.parse(bodyText);
        setResponse(JSON.stringify(parsed, null, 2));
      } catch {
        setResponse(bodyText);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Request failed');
      setResponse('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main>
      <h1>Electron + React + TypeScript</h1>
      <label htmlFor="url-input">URL</label>
      <input
        id="url-input"
        type="url"
        value={url}
        onChange={(event) => setUrl(event.target.value)}
        placeholder="https://jsonplaceholder.typicode.com/posts/1"
      />
      <button type="button" onClick={sendGetRequest} disabled={loading}>
        {loading ? 'Loading...' : 'Send GET'}
      </button>
      {error && <p role="alert">{error}</p>}
      <pre data-testid="response-output">{response}</pre>
    </main>
  );
};

export default App;

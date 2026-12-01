// After a crawl: what happened to each URL the user entered, and the way to its graph.

const REASONS = [
  [/^http_403|^http_401/, 'This website blocks automated crawlers, so its text could not be fetched. Copy the text into the AI Analytics tab to get a graph from it.'],
  [/^http_429/, 'The website limited our requests. Try again in a few minutes.'],
  [/^http_404/, 'This page does not exist. Check the URL.'],
  [/^http_/, 'The website returned an error. Try again later.'],
  [/^blocked_by_robots/, "This website's robots.txt does not allow crawling this page."],
  [/^network_error/, 'This address could not be reached. Check the URL and your internet connection.'],
  [/^timeout/, 'The website took too long to respond. Try again.'],
  [/^not_html/, 'This URL is not a web page (it may be a PDF or a file).'],
  [/^too_large/, 'This page is too large to process.'],
  [/^too_short|^no_main_content/, 'This page has almost no text. It may build its content with JavaScript, which the crawler cannot read.'],
  [/^language_filtered/, 'This page is not in the languages you selected.'],
];
const explain = (reason) => REASONS.find(([re]) => re.test(reason || ''))?.[1] || 'No usable text was found at this URL.';

export default function CrawlOutcome({ seeds, onShowGraph }) {
  if (!seeds?.length) return null;
  return (
    <section className="card outcome">
      <h2>Result for your URL{seeds.length > 1 ? 's' : ''}</h2>
      <ul>
        {seeds.map((s) => (
          <li key={s.url} className={s.documents ? 'ok' : 'fail'}>
            <div className="outcome-main">
              <span className="url" title={s.url}>{s.url}</span>
              {s.documents > 0 ? (
                <span className="muted small">
                  {s.documents} page{s.documents === 1 ? '' : 's'} collected
                  {s.saved === 0 ? '. Not saved, so open a page below to see its graph.' : ''}
                </span>
              ) : (
                <span className="small outcome-reason" role="alert">No graph could be made. {explain(s.reason)}</span>
              )}
            </div>
            {s.saved > 0 && <button type="button" className="primary" onClick={() => onShowGraph(s.url)}>View knowledge graph</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}

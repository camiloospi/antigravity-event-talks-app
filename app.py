import time
import requests
import feedparser
from bs4 import BeautifulSoup
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

# Cache configuration
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
CACHE_EXPIRY_SECONDS = 300  # 5 minutes
_cache = {
    "data": None,
    "last_fetched": 0
}

def parse_entry_summary(entry_title, entry_link, summary_html):
    """
    Parses the HTML summary of a feed entry and splits it into individual updates
    grouped by update type (e.g. Feature, Deprecation, Changed).
    """
    soup = BeautifulSoup(summary_html, "html.parser")
    
    # Check if there are any h3 tags indicating categories
    h3_tags = soup.find_all("h3")
    if not h3_tags:
        text_content = soup.get_text().strip()
        return [{
            "id": f"{entry_title}-0",
            "date": entry_title,
            "link": entry_link,
            "type": "Update",
            "html": summary_html,
            "text": text_content
        }]
    
    updates = []
    current_type = None
    current_content = []
    index = 0
    
    # Iterate through siblings to group content under their respective h3 tags
    for child in soup.contents:
        if child.name == "h3":
            if current_type or current_content:
                type_name = current_type if current_type else "Update"
                html_content = "".join(str(c) for c in current_content).strip()
                temp_soup = BeautifulSoup(html_content, "html.parser")
                text_content = temp_soup.get_text().strip()
                
                updates.append({
                    "id": f"{entry_title}-{index}",
                    "date": entry_title,
                    "link": entry_link,
                    "type": type_name,
                    "html": html_content,
                    "text": text_content
                })
                index += 1
            current_type = child.get_text().strip()
            current_content = []
        else:
            if child.name or (isinstance(child, str) and child.strip()):
                current_content.append(child)
                
    # Save the last update
    if current_type or current_content:
        type_name = current_type if current_type else "Update"
        html_content = "".join(str(c) for c in current_content).strip()
        temp_soup = BeautifulSoup(html_content, "html.parser")
        text_content = temp_soup.get_text().strip()
        
        updates.append({
            "id": f"{entry_title}-{index}",
            "date": entry_title,
            "link": entry_link,
            "type": type_name,
            "html": html_content,
            "text": text_content
        })
        
    return updates

def fetch_and_parse_feed(force_refresh=False):
    """
    Fetches the BigQuery Release Notes RSS/Atom feed and parses it.
    Uses an in-memory cache to avoid redundant network calls.
    """
    current_time = time.time()
    
    # Return cached data if valid and refresh not forced
    if not force_refresh and _cache["data"] and (current_time - _cache["last_fetched"] < CACHE_EXPIRY_SECONDS):
        return _cache["data"], False
    
    try:
        # Fetching the feed XML content
        response = requests.get(FEED_URL, timeout=10)
        response.raise_for_status()
        
        # Parse using feedparser
        feed_data = feedparser.parse(response.content)
        
        all_updates = []
        for entry in feed_data.entries:
            entry_title = entry.title  # Usually the date, e.g. "June 15, 2026"
            entry_link = entry.link
            
            # The summary contains the HTML content of release notes
            summary_html = entry.summary if hasattr(entry, "summary") else ""
            if not summary_html and hasattr(entry, "content"):
                summary_html = entry.content[0].value
                
            entry_updates = parse_entry_summary(entry_title, entry_link, summary_html)
            all_updates.extend(entry_updates)
            
        # Update cache
        _cache["data"] = all_updates
        _cache["last_fetched"] = current_time
        return all_updates, True
        
    except Exception as e:
        print(f"Error fetching feed: {e}")
        # Return stale cache if available, else empty list
        if _cache["data"]:
            return _cache["data"], False
        raise e

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/releases")
def get_releases():
    force_refresh = request.args.get("refresh", "false").lower() == "true"
    try:
        releases, is_new = fetch_and_parse_feed(force_refresh=force_refresh)
        return jsonify({
            "success": True,
            "releases": releases,
            "cached": not is_new,
            "last_updated": time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(_cache["last_fetched"]))
        })
    except Exception as e:
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)

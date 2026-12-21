// 天気予報アプリ
// 使う API（どちらも Open-Meteo、API キー不要）
//   1. 都市名 → 緯度経度   https://geocoding-api.open-meteo.com/v1/search
//   2. 緯度経度 → 天気予報 https://api.open-meteo.com/v1/forecast

const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

// WMO 天気コード → 表示。コード表は Open-Meteo のドキュメントにある
function describeWeather(code) {
  if (code === 0) return ["☀️", "快晴"];
  if (code <= 2) return ["🌤️", "晴れ"];
  if (code === 3) return ["☁️", "くもり"];
  if (code === 45 || code === 48) return ["🌫️", "霧"];
  if (code >= 51 && code <= 57) return ["🌦️", "霧雨"];
  if (code >= 61 && code <= 67) return ["🌧️", "雨"];
  if (code >= 71 && code <= 77) return ["🌨️", "雪"];
  if (code >= 80 && code <= 82) return ["🌧️", "にわか雨"];
  if (code >= 85 && code <= 86) return ["🌨️", "にわか雪"];
  if (code >= 95) return ["⛈️", "雷雨"];
  return ["❔", "不明"];
}

// fetch は HTTP エラー(404 など)では例外にならないので、ok を見て自分で投げる
async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function searchCityOnce(name) {
  // URLSearchParams が日本語をエンコードしてくれる
  const params = new URLSearchParams({ name: name, count: 5, language: "ja", format: "json" });
  const data = await getJson(`${GEO_URL}?${params}`);
  return data.results || [];      // 見つからないとき results 自体がない
}

// この API は日本語だと正式名でしか当たらない（「大阪」は 0 件、「大阪市」なら当たる）。
// そこで 0 件のときは「市」「都」を付けて順に試す。
async function searchCity(name) {
  const tries = /[市区町村都道府県]$/.test(name) ? [name] : [name, name + "市", name + "都"];
  for (const candidate of tries) {
    const results = await searchCityOnce(candidate);
    if (results.length > 0) return results;
  }
  return [];
}

async function getForecast(lat, lon) {
  const params = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: "auto",
  });
  const data = await getJson(`${FORECAST_URL}?${params}`);
  // API は「項目ごとの配列」で返すので、「日ごとのオブジェクト」に並べ替える
  const d = data.daily;
  return d.time.map((date, i) => ({
    date: date,
    code: d.weather_code[i],
    max: d.temperature_2m_max[i],
    min: d.temperature_2m_min[i],
    rain: d.precipitation_probability_max[i],
  }));
}

// --- 画面 -----------------------------------------------------------------

const $ = id => document.getElementById(id);
const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

function placeLabel(place) {
  return [place.name, place.admin1, place.country].filter(Boolean).join(" / ");
}

async function showForecast(place) {
  $("place").textContent = placeLabel(place);
  $("days").innerHTML = "";
  $("status").textContent = "読み込み中…";
  try {
    const days = await getForecast(place.latitude, place.longitude);
    $("status").textContent = "";
    for (const day of days) {
      const [icon, label] = describeWeather(day.code);
      // "YYYY-MM-DD" を new Date に渡すと UTC 扱いになるので、年月日を分けて渡す
      const [y, m, dd] = day.date.split("-").map(Number);
      const weekday = WEEKDAYS[new Date(y, m - 1, dd).getDay()];

      const div = document.createElement("div");
      div.className = "day";
      div.innerHTML = `
        <small>${m}/${dd}（${weekday}）</small>
        <div class="icon" aria-hidden="true">${icon}</div>
        <div>${label}</div>
        <div><span class="max">${Math.round(day.max)}°</span> / <span class="min">${Math.round(day.min)}°</span></div>
        <small>降水 ${day.rain ?? "-"}%</small>`;
      $("days").appendChild(div);
    }
  } catch (err) {
    $("status").textContent = "天気を取得できませんでした。時間をおいて試してください。";
    console.error(err);
  }
}

$("search-form").addEventListener("submit", async event => {
  event.preventDefault();
  const name = $("city").value.trim();
  $("candidates").innerHTML = "";
  if (name === "") {
    $("error").textContent = "都市名を入力してください";
    return;
  }
  $("error").textContent = "検索中…";

  try {
    const results = await searchCity(name);
    if (results.length === 0) {
      $("error").textContent = `「${name}」は見つかりませんでした`;
      return;
    }
    $("error").textContent = "";
    if (results.length === 1) {
      showForecast(results[0]);
      return;
    }
    // 同じ名前の地名が複数あるときは選んでもらう
    for (const place of results) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary";
      button.textContent = placeLabel(place);   // 外部データなので textContent
      button.addEventListener("click", () => showForecast(place));
      $("candidates").appendChild(button);
    }
    showForecast(results[0]);
  } catch (err) {
    $("error").textContent = "通信に失敗しました。ネットワークを確認してください。";
    console.error(err);
  }
});

// 最初は東京を表示しておく
showForecast({ name: "東京", country: "日本", latitude: 35.6895, longitude: 139.6917 });

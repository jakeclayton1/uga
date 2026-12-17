#!/usr/bin/env python3
"""Build data/history.js: every Georgia football game from 1980 through 2024.

Source: the CollegeFootballData "starter pack" CSVs as mirrored in
https://github.com/semmertime/cfb_historical_games (games.csv, teams.csv,
team_colors.csv, game_stats/, season_stats/, advanced_season_stats/).

Usage:  python3 scripts/build_history.py /path/to/cfb_historical_games
Seasons from 2025 on are loaded live from ESPN by the dashboard itself.
"""
import csv, json, sys, os, datetime as dt
from zoneinfo import ZoneInfo

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), "..", "data", "history.js")
FIRST, LAST = 1980, 2024
UGA = "Georgia"
ET = ZoneInfo("America/New_York")

def rd(name):
    with open(os.path.join(SRC, name), newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))

def num(v, cast=float):
    try:
        return cast(v)
    except (TypeError, ValueError):
        return None

# ---------- venues -------------------------------------------------------
# Stadiums keyed by a short code. Home-field games use the home team's
# stadium from teams.csv; neutral sites and bowls are mapped by hand.
VENUES = {
    "sanford":   ["Sanford Stadium", "Athens, GA", 33.9498, -83.3734],
    "jax":       ["Gator Bowl / EverBank Stadium", "Jacksonville, FL", 30.3239, -81.6373],
    "superdome": ["Caesars Superdome", "New Orleans, LA", 29.9511, -90.0812],
    "gadome":    ["Georgia Dome", "Atlanta, GA", 33.7577, -84.4016],
    "mbs":       ["Mercedes-Benz Stadium", "Atlanta, GA", 33.7554, -84.4008],
    "fulton":    ["Atlanta-Fulton County Stadium", "Atlanta, GA", 33.7395, -84.3895],
    "boa":       ["Bank of America Stadium", "Charlotte, NC", 35.2258, -80.8528],
    "lucas":     ["Lucas Oil Stadium", "Indianapolis, IN", 39.7601, -86.1639],
    "sofi":      ["SoFi Stadium", "Inglewood, CA", 33.9535, -118.3392],
    "rose":      ["Rose Bowl", "Pasadena, CA", 34.1613, -118.1676],
    "hardrock":  ["Hard Rock Stadium", "Miami Gardens, FL", 25.9580, -80.2389],
    "orlando":   ["Camping World Stadium", "Orlando, FL", 28.5392, -81.4029],
    "rjs":       ["Raymond James Stadium", "Tampa, FL", 27.9759, -82.5033],
    "tampa":     ["Tampa Stadium", "Tampa, FL", 27.9786, -82.5070],
    "liberty":   ["Simmons Bank Liberty Stadium", "Memphis, TN", 35.1213, -89.9774],
    "nissan":    ["Nissan Stadium", "Nashville, TN", 36.1665, -86.7713],
    "cotton":    ["Cotton Bowl", "Dallas, TX", 32.7795, -96.7593],
    "sun":       ["Sun Bowl Stadium", "El Paso, TX", 31.7735, -106.5084],
    "shreve":    ["Independence Stadium", "Shreveport, LA", 32.4757, -93.7929],
    "aloha":     ["Aloha Stadium", "Honolulu, HI", 21.3727, -157.9302],
}
VENUE_IDS = {"3712": "jax", "3493": "superdome", "3495": "gadome", "5348": "mbs",
             "3628": "boa", "3812": "lucas", "7065": "sofi", "1056": "rose",
             "3948": "hardrock", "3805": "liberty", "3810": "nissan",
             "347": "rjs", "3886": "rjs"}
# Neutral-site games with no venue id in the source: (season, opponent) -> venue
MANUAL = {
    (1980, "Notre Dame"): "superdome", (1981, "Pittsburgh"): "superdome",
    (1982, "Penn State"): "superdome", (1983, "Texas"): "cotton",
    (1984, "Florida State"): "orlando", (1985, "Arizona"): "sun",
    (1986, "Boston College"): "tampa", (1987, "Arkansas"): "liberty",
    (1988, "Michigan State"): "jax", (1989, "Syracuse"): "fulton",
    (1991, "Arkansas"): "shreve", (1992, "Ohio State"): "orlando",
    (1995, "Virginia"): "gadome", (1997, "Wisconsin"): "tampa",
    (1998, "Virginia"): "gadome", (1999, "Purdue"): "rjs",
    (2000, "Virginia"): "aloha", (2003, "Purdue"): "orlando",
    (2008, "Michigan State"): "orlando", (2009, "Texas A&M"): "shreve",
    (2011, "LSU"): "gadome", (2012, "Nebraska"): "orlando",
    (2013, "Nebraska"): "jax",
}

teams = {r["school"]: r for r in rd("teams.csv")}
colors = {r["team"]: r["color"] for r in rd("team_colors.csv")}

def team_home(school):
    t = teams.get(school)
    if not t or not t["location"]:
        return None
    lat, lon = (float(x) for x in t["location"].strip("()").split(","))
    key = "home:" + school
    VENUES.setdefault(key, [t["home_venue"] or (school + " home"),
                            f'{t["city"]}, {t["state"]}', round(lat, 4), round(lon, 4)])
    return key

def venue_for(g, opp, season, neutral):
    vid = g["venue_id"]
    if vid in VENUE_IDS:
        return VENUE_IDS[vid]
    if (season, opp) in MANUAL:
        return MANUAL[(season, opp)]
    if opp == "Florida" and season not in (1994, 1995):
        return "jax"  # The World's Largest Outdoor Cocktail Party
    if neutral:
        raise SystemExit(f"Unmapped neutral site: {season} vs {opp} ({vid})")
    home = g["home_team"]
    if home == UGA:
        return "sanford"
    return team_home(home)

# ---------- box scores (2004+) --------------------------------------------
BOX = {}
for y in range(FIRST, LAST + 1):
    p = os.path.join(SRC, "game_stats", f"{y}.csv")
    if not os.path.exists(p):
        continue
    for r in rd(os.path.join("game_stats", f"{y}.csv")):
        BOX[(r["game_id"], r["team"])] = r

def box(gid, team):
    r = BOX.get((gid, team))
    if not r:
        return None
    third = r["thirdDownEff"].split("-") if r["thirdDownEff"] else None
    pen = r["totalPenaltiesYards"].split("-") if r["totalPenaltiesYards"] else None
    return {
        "yds": num(r["totalYards"], int), "rush": num(r["rushingYards"], int),
        "pass": num(r["netPassingYards"], int), "fd": num(r["firstDowns"], int),
        "to": num(r["turnovers"], int), "top": r.get("possessionTime") or None,
        "third": "-".join(third) if third else None,
        "pen": num(pen[0], int) if pen else None, "sacks": num(r.get("sacks"), float),
        "ca": r.get("completionAttempts") or None,
    }

# ---------- games ----------------------------------------------------------
games = []
for g in rd("games.csv"):
    season = int(g["season"])
    if not (FIRST <= season <= LAST) or UGA not in (g["home_team"], g["away_team"]):
        continue
    if g["home_points"] == "" or g["away_points"] == "":
        continue
    home = g["home_team"] == UGA
    us, them = ("home", "away") if home else ("away", "home")
    opp = g[them + "_team"]
    neutral = g["neutral_site"] == "TRUE" or (opp == "Florida" and season not in (1994, 1995))
    v = venue_for(g, opp, season, neutral)
    if v and v != "sanford" and not v.startswith("home:"):
        neutral = True  # bowl games and SEC title games missing the flag
    # kickoff: CFBD stores UTC; midnight usually means "time unknown"
    raw = dt.datetime.strptime(g["start_date"], "%Y-%m-%d %I:%M:%S %p") if " " in g["start_date"] \
        else dt.datetime.strptime(g["start_date"], "%Y-%m-%d")
    if raw.hour or raw.minute:
        local = raw.replace(tzinfo=dt.timezone.utc).astimezone(ET)
        date, kick = local.strftime("%Y-%m-%d"), local.strftime("%H:%M")
    else:
        date, kick = raw.strftime("%Y-%m-%d"), None
    ls = lambda k: json.loads(g[k + "_line_scores"]) if g[k + "_line_scores"] not in ("", "[]") else None
    rec = {
        "id": g["id"], "s": season, "post": g["season_type"] == "postseason", "wk": num(g["week"], int),
        "d": date, "k": kick,
        "site": "N" if neutral else ("H" if home else "A"),
        "opp": opp, "oid": g[them + "_team_id"], "oconf": g[them + "_conference"] or None,
        "pf": int(g[us + "_points"]), "pa": int(g[them + "_points"]),
        "lsU": ls(us), "lsO": ls(them),
        "att": num(g["attendance"], int) or None,
        "v": v,
        "note": g["notes"] or None, "conf": g["conference_game"] == "TRUE",
        "ex": round(num(g["excitement"]), 2) if num(g["excitement"]) is not None else None,
        "elo": num(g[us + "_start_elo"], int), "eloO": num(g[them + "_start_elo"], int),
        "eloEnd": num(g[us + "_end_elo"], int),
        "wp": round(num(g[us + "_postgame_win_prob"]), 3) if num(g[us + "_postgame_win_prob"]) is not None else None,
        "bU": box(g["id"], UGA), "bO": box(g["id"], opp),
    }
    games.append({k: v for k, v in rec.items() if v is not None and v is not False})
games.sort(key=lambda r: r["d"])

# ---------- season totals & advanced (2003/2004+) -------------------------
seasons = {}
for y in range(FIRST, LAST + 1):
    p = os.path.join("season_stats", f"{y}.csv")
    if os.path.exists(os.path.join(SRC, p)):
        for r in rd(p):
            if r["team"] == UGA:
                pick = ["totalYards", "totalYardsOpponent", "rushingYards", "rushingYardsOpponent",
                        "netPassingYards", "netPassingYardsOpponent", "turnovers", "turnoversOpponent",
                        "sacks", "sacksOpponent", "passingTDs", "rushingTDs", "games",
                        "thirdDownConversions", "thirdDowns", "penaltyYards"]
                seasons.setdefault(y, {}).update({k: num(r.get(k), int) for k in pick if r.get(k) not in (None, "")})
    p = os.path.join("advanced_season_stats", f"{y}.csv")
    if os.path.exists(os.path.join(SRC, p)):
        for r in rd(p):
            if r["team"] == UGA:
                seasons.setdefault(y, {}).update({
                    "offPPA": round(num(r["offense_ppa"]), 3), "defPPA": round(num(r["defense_ppa"]), 3),
                    "offSR": round(num(r["offense_successRate"]), 3), "defSR": round(num(r["defense_successRate"]), 3),
                    "offExp": round(num(r["offense_explosiveness"]), 3), "defExp": round(num(r["defense_explosiveness"]), 3),
                })

# ---------- opponent identity --------------------------------------------
opps = {}
for g in games:
    t = teams.get(g["opp"], {})
    opps[g["opp"]] = {"id": g["oid"], "color": colors.get(g["opp"]), "mascot": t.get("mascot") or None}
# Team homes for every FBS school, so live (ESPN) games can be placed on the map
homes = {}
for t in teams.values():
    if t["classification"] in ("fbs", "fcs") and t["location"]:
        lat, lon = (round(float(x), 4) for x in t["location"].strip("()").split(","))
        homes[t["id"]] = [t["school"], t["home_venue"], f'{t["city"]}, {t["state"]}', lat, lon]

used = {g["v"] for g in games} | set(VENUE_IDS.values()) | {"sanford"}
payload = {
    "source": "CollegeFootballData.com via github.com/semmertime/cfb_historical_games",
    "built": dt.date.today().isoformat(), "first": FIRST, "last": LAST,
    "games": games, "seasons": seasons, "opps": opps,
    "venues": {k: v for k, v in VENUES.items() if k in used},
    "venueIds": VENUE_IDS, "homes": homes,
    "sec": sorted(t["id"] for t in teams.values() if t["conference"] == "SEC"),
}
with open(OUT, "w", encoding="utf-8") as f:
    f.write("// Generated by scripts/build_history.py - do not edit by hand.\n")
    f.write("window.UGA_HISTORY = ")
    json.dump(payload, f, separators=(",", ":"), ensure_ascii=False)
    f.write(";\n")
print(f"{len(games)} games, {len(payload['venues'])} venues, {os.path.getsize(OUT)//1024} KB -> {OUT}")

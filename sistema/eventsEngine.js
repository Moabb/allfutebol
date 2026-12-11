// eventsEngine.js - Registro e Consolidação Automática de Eventos e Métricas (Fase 3)

export const EMPTY_PLAYER_STATS = {
    games: 0,
    goals: 0,
    assists: 0,
    yellowCards: 0,
    redCards: 0,
    fouls: 0
};

const EVENT_TO_STAT_FIELD = {
    goal: "goals",
    assist: "assists",
    yellow_card: "yellowCards",
    red_card: "redCards",
    foul: "fouls"
};

export function normalizePlayerStats(rawStats = {}) {
    return {
        games: Number(rawStats.games) || 0,
        goals: Number(rawStats.goals) || 0,
        assists: Number(rawStats.assists) || 0,
        yellowCards: Number(rawStats.yellowCards) || 0,
        redCards: Number(rawStats.redCards) || 0,
        fouls: Number(rawStats.fouls) || 0
    };
}

export function createMatchEventRecord({ matchId, tournamentId = "", side = "home", teamId = "", playerId = "", playerName = "", type = "goal", minute = 0, assistPlayerId = "", assistPlayerName = "" }) {
    return {
        id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        matchId: matchId || "",
        tournamentId: tournamentId || "",
        side,
        teamId: teamId || "",
        playerId: playerId || "",
        playerName: playerName || "",
        type,
        minute: Number(minute) || 0,
        assistPlayerId: assistPlayerId || "",
        assistPlayerName: assistPlayerName || "",
        createdAt: Date.now()
    };
}

export function applyEventDeltaToPlayerStats(currentStats = {}, eventType, delta = 1) {
    const base = normalizePlayerStats(currentStats);
    const field = EVENT_TO_STAT_FIELD[eventType];
    if (!field) return base;
    base[field] = Math.max(0, base[field] + delta);
    return base;
}

export function consolidateTournamentScorersAndCards(tournamentId, playersMap = {}, teamsMap = {}, matchesMap = {}) {
    const allowedTeamIds = new Set();
    if (tournamentId) {
        Object.entries(teamsMap || {}).forEach(([tid, tm]) => {
            if (tm && tm.tournamentId === tournamentId) {
                allowedTeamIds.add(tid);
            }
        });
    }

    const rows = Object.entries(playersMap || {})
        .filter(([, p]) => {
            if (!p || !p.name) return false;
            if (!tournamentId) return true;
            return allowedTeamIds.has(p.teamId);
        })
        .map(([id, p]) => {
            const st = normalizePlayerStats(p.stats);
            const tm = teamsMap?.[p.teamId] || {};
            return {
                playerId: id,
                number: Number(p.number) || 0,
                name: p.name,
                teamId: p.teamId || "",
                teamName: tm.name || "Sem time",
                teamLogo: tm.logoUrl || "",
                position: p.position || "-",
                ...st
            };
        });

    const scorers = [...rows]
        .filter(r => r.goals > 0 || r.assists > 0)
        .sort((a, b) => {
            if (b.goals !== a.goals) return b.goals - a.goals;
            if (b.assists !== a.assists) return b.assists - a.assists;
            return String(a.name).localeCompare(String(b.name), "pt-BR");
        });

    const cards = [...rows]
        .filter(r => r.yellowCards > 0 || r.redCards > 0)
        .sort((a, b) => {
            if (b.redCards !== a.redCards) return b.redCards - a.redCards;
            if (b.yellowCards !== a.yellowCards) return b.yellowCards - a.yellowCards;
            return String(a.name).localeCompare(String(b.name), "pt-BR");
        });

    // Soma também eventos diretos de partidas do campeonato caso existam
    const matchEvents = [];
    Object.values(matchesMap || {}).forEach(match => {
        if (!match) return;
        const mTournId = match.meta?.tournamentId || match.tournamentId || "";
        if (tournamentId && mTournId !== tournamentId) return;
        const evts = match.events ? Object.values(match.events) : [];
        evts.forEach(ev => matchEvents.push(ev));
    });

    return {
        allPlayers: rows,
        scorers,
        cards,
        matchEvents: matchEvents.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    };
}
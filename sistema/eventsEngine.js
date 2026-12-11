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

    const statsByPlayerId = {};
    const rows = Object.entries(playersMap || {})
        .filter(([, p]) => {
            if (!p || !p.name) return false;
            if (!tournamentId) return true;
            return allowedTeamIds.has(p.teamId);
        })
        .map(([id, p]) => {
            const st = normalizePlayerStats(p.stats);
            const tm = teamsMap?.[p.teamId] || {};
            const row = {
                playerId: id,
                number: Number(p.number) || 0,
                name: p.name,
                teamId: p.teamId || "",
                teamName: tm.name || "Sem time",
                teamLogo: tm.logoUrl || "",
                position: p.position || "-",
                ...st
            };
            statsByPlayerId[id] = row;
            return row;
        });

    const matchEvents = [];
    Object.values(matchesMap || {}).forEach(match => {
        if (!match) return;
        const mTournId = match.meta?.tournamentId || match.tournamentId || "";
        if (tournamentId && mTournId !== tournamentId) return;

        const evts = match.events ? Object.values(match.events) : [];
        evts.forEach(ev => {
            if (!ev) return;
            matchEvents.push(ev);

            // Se o evento aponta para um jogador já presente em playersMap, ele já teve stats atualizados no clique
            if (ev.playerId && statsByPlayerId[ev.playerId]) return;

            const targetKey = ev.playerId
                ? `evt_pl_${ev.playerId}`
                : `evt_team_${ev.teamId || ev.side || "unknown"}_${ev.playerName || "sem_jogador"}`;

            if (!statsByPlayerId[targetKey]) {
                const tm = teamsMap?.[ev.teamId] || {};
                const sideName = ev.side === "home"
                    ? (match.config?.home?.name || "Casa")
                    : (ev.side === "away" ? (match.config?.away?.name || "Visitante") : "Sem time");

                statsByPlayerId[targetKey] = {
                    playerId: targetKey,
                    number: 0,
                    name: ev.playerName || `Registro da Equipe (${sideName})`,
                    teamId: ev.teamId || "",
                    teamName: tm.name || sideName,
                    teamLogo: tm.logoUrl || "",
                    position: "-",
                    ...normalizePlayerStats({})
                };
            }

            const updated = applyEventDeltaToPlayerStats(statsByPlayerId[targetKey], ev.type, 1);
            Object.assign(statsByPlayerId[targetKey], updated);
        });
    });

    const consolidatedRows = Object.values(statsByPlayerId);

    const scorers = [...consolidatedRows]
        .filter(r => r.goals > 0 || r.assists > 0)
        .sort((a, b) => {
            if (b.goals !== a.goals) return b.goals - a.goals;
            if (b.assists !== a.assists) return b.assists - a.assists;
            return String(a.name).localeCompare(String(b.name), "pt-BR");
        });

    const cards = [...consolidatedRows]
        .filter(r => r.yellowCards > 0 || r.redCards > 0)
        .sort((a, b) => {
            if (b.redCards !== a.redCards) return b.redCards - a.redCards;
            if (b.yellowCards !== a.yellowCards) return b.yellowCards - a.yellowCards;
            return String(a.name).localeCompare(String(b.name), "pt-BR");
        });

    return {
        allPlayers: consolidatedRows.length ? consolidatedRows : rows,
        scorers,
        cards,
        matchEvents: matchEvents.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    };
}
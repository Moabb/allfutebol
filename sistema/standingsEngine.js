// standingsEngine.js - Motor de Classificação, Encerramento e Avanço de Fase (Fase 3)

export function getPenaltyScore(penaltiesArr = []) {
    if (!Array.isArray(penaltiesArr)) return 0;
    return penaltiesArr.filter(v => v === 1 || v === "1" || v === "goal" || v === "scored").length;
}

export function resolveMatchWinner(homeGoals, awayGoals, homePenalties = [], awayPenalties = []) {
    const hg = Number(homeGoals) || 0;
    const ag = Number(awayGoals) || 0;

    if (hg > ag) return { winnerSide: "home", isDraw: false, decidedByPenalties: false };
    if (ag > hg) return { winnerSide: "away", isDraw: false, decidedByPenalties: false };

    const hp = getPenaltyScore(homePenalties);
    const ap = getPenaltyScore(awayPenalties);

    if (hp > ap) return { winnerSide: "home", isDraw: false, decidedByPenalties: true };
    if (ap > hp) return { winnerSide: "away", isDraw: false, decidedByPenalties: true };

    return { winnerSide: null, isDraw: true, decidedByPenalties: false };
}

function createEmptyTeamRow(team, groupLetter = null) {
    return {
        teamId: team.id,
        name: team.name || "Time",
        shortName: team.shortName || (team.name || "TM").slice(0, 3).toUpperCase(),
        logoUrl: team.logoUrl || "",
        group: groupLetter || team.group || null,
        pts: 0,
        p: 0,
        w: 0,
        d: 0,
        l: 0,
        gf: 0,
        ga: 0,
        gd: 0
    };
}

export function compareStandingsRows(a, b) {
    if (b.pts !== a.pts) return b.pts - a.pts;
    if (b.w !== a.w) return b.w - a.w;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return String(a.name).localeCompare(String(b.name), "pt-BR");
}

export function calculateTournamentStandings(tournamentId, tournament = {}, teamsMap = {}, matchesMap = {}) {
    const tableByTeamId = {};

    // 1. Inicializa times vinculados ao campeonato
    Object.entries(teamsMap || {}).forEach(([id, tm]) => {
        if (tm && tm.tournamentId === tournamentId) {
            tableByTeamId[id] = createEmptyTeamRow({ id, ...tm });
        }
    });

    // Garante que times presentes nos grupos também estejam na tabela
    const rawGroups = tournament.groups || {};
    Object.entries(rawGroups).forEach(([gKey, list]) => {
        const arr = Array.isArray(list) ? list : Object.values(list || {});
        arr.forEach(item => {
            if (item && item.id) {
                if (!tableByTeamId[item.id]) {
                    tableByTeamId[item.id] = createEmptyTeamRow(item, gKey);
                } else {
                    tableByTeamId[item.id].group = gKey;
                }
            }
        });
    });

    // 2. Computa partidas encerradas ou com placar registrado vinculadas ao campeonato
    Object.values(matchesMap || {}).forEach(match => {
        if (!match) return;
        const mTournId = match.meta?.tournamentId || match.tournamentId || "";
        if (mTournId !== tournamentId) return;

        // Só contabiliza partidas marcadas como encerradas ou que já tenham iniciado/pontuado
        const isFinished = Boolean(match.finished) || Boolean(match.overlays?.endgame);
        const hasTimerOrGoals =
            (Number(match.timer?.seconds) || 0) > 0 ||
            (Number(match.stats?.home?.goals) || 0) > 0 ||
            (Number(match.stats?.away?.goals) || 0) > 0;

        if (!isFinished && !hasTimerOrGoals) return;

        const homeName = match.config?.home?.name || "";
        const awayName = match.config?.away?.name || "";

        const homeEntry = Object.values(tableByTeamId).find(r => r.name.toLowerCase() === homeName.toLowerCase());
        const awayEntry = Object.values(tableByTeamId).find(r => r.name.toLowerCase() === awayName.toLowerCase());

        if (!homeEntry || !awayEntry) return;

        const hg = Number(match.stats?.home?.goals) || 0;
        const ag = Number(match.stats?.away?.goals) || 0;

        homeEntry.p += 1;
        awayEntry.p += 1;

        homeEntry.gf += hg;
        homeEntry.ga += ag;
        homeEntry.gd = homeEntry.gf - homeEntry.ga;

        awayEntry.gf += ag;
        awayEntry.ga += hg;
        awayEntry.gd = awayEntry.gf - awayEntry.ga;

        if (hg > ag) {
            homeEntry.w += 1;
            homeEntry.pts += 3;
            awayEntry.l += 1;
        } else if (ag > hg) {
            awayEntry.w += 1;
            awayEntry.pts += 3;
            homeEntry.l += 1;
        } else {
            homeEntry.d += 1;
            awayEntry.d += 1;
            homeEntry.pts += 1;
            awayEntry.pts += 1;
        }
    });

    const general = Object.values(tableByTeamId).sort(compareStandingsRows);

    // 3. Agrupa por grupo quando existir estrutura de grupos
    const byGroup = {};
    const groupKeys = Object.keys(rawGroups).sort();
    groupKeys.forEach(gKey => {
        byGroup[gKey] = general.filter(row => row.group === gKey).sort(compareStandingsRows);
    });

    return { general, byGroup };
}

export function applyMatchResultToFixtures(fixturesList = [], fixtureId, matchState = {}) {
    const list = Array.isArray(fixturesList)
        ? fixturesList.map(item => ({ ...item }))
        : Object.values(fixturesList || {}).map(item => ({ ...item }));

    const idx = list.findIndex(fx => fx.id === fixtureId);
    if (idx === -1) return list;

    const fx = list[idx];
    const hg = Number(matchState.stats?.home?.goals) || 0;
    const ag = Number(matchState.stats?.away?.goals) || 0;
    const hp = getPenaltyScore(matchState.penalties?.home);
    const ap = getPenaltyScore(matchState.penalties?.away);

    const outcome = resolveMatchWinner(hg, ag, matchState.penalties?.home, matchState.penalties?.away);

    let winnerTeamId = null;
    let winnerName = null;

    if (outcome.winnerSide === "home") {
        winnerTeamId = fx.homeTeamId || null;
        winnerName = fx.homeName || matchState.config?.home?.name || null;
    } else if (outcome.winnerSide === "away") {
        winnerTeamId = fx.awayTeamId || null;
        winnerName = fx.awayName || matchState.config?.away?.name || null;
    }

    list[idx] = {
        ...fx,
        homeGoals: hg,
        awayGoals: ag,
        homePenalties: outcome.decidedByPenalties || hp > 0 || ap > 0 ? hp : null,
        awayPenalties: outcome.decidedByPenalties || hp > 0 || ap > 0 ? ap : null,
        winnerTeamId,
        winnerName,
        status: "finished"
    };

    // Propaga vencedor para o próximo confronto do mata-mata, se configurado
    if (winnerTeamId && fx.nextMatchId && fx.nextMatchSlot) {
        const nextIdx = list.findIndex(item => item.id === fx.nextMatchId);
        if (nextIdx !== -1) {
            const slotPrefix = fx.nextMatchSlot === "away" ? "away" : "home";
            list[nextIdx] = {
                ...list[nextIdx],
                [`${slotPrefix}TeamId`]: winnerTeamId,
                [`${slotPrefix}Name`]: winnerName || list[nextIdx][`${slotPrefix}Name`]
            };
        }
    }

    return list;
}
// tournamentEngine.js - Motor de Formatos, Sorteios e Chaveamentos (Fase 2)

const GROUP_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export function shuffleArray(items) {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

export function normalizeGroupsStructure(rawGroups = {}, groupCount = 4) {
    const safeCount = Math.max(1, Math.min(26, Number(groupCount) || 4));
    const groups = {};

    for (let i = 0; i < safeCount; i++) {
        const gKey = GROUP_LETTERS[i];
        const list = Array.isArray(rawGroups?.[gKey])
            ? rawGroups[gKey]
            : Object.values(rawGroups?.[gKey] || {});

        groups[gKey] = list
            .filter(item => item && item.id)
            .map(item => ({ ...item, group: gKey }));
    }

    return groups;
}

export function assignTeamToGroup(rawGroups = {}, team, targetGroupKey = "", groupCount = 4) {
    if (!team || !team.id) {
        return normalizeGroupsStructure(rawGroups, groupCount);
    }

    const groups = normalizeGroupsStructure(rawGroups, groupCount);

    Object.keys(groups).forEach(gKey => {
        groups[gKey] = groups[gKey].filter(item => item.id !== team.id);
    });

    const normalizedTarget = String(targetGroupKey || "").toUpperCase();
    if (normalizedTarget && groups[normalizedTarget]) {
        groups[normalizedTarget].push({
            id: team.id,
            name: team.name,
            shortName: team.shortName || "",
            logoUrl: team.logoUrl || "",
            pot: team.pot ?? 0,
            coach: team.coach || "",
            tactic: team.tactic || "4-4-2",
            color1: team.color1 || "#3b82f6",
            color2: team.color2 || "#ffffff",
            group: normalizedTarget
        });
    }

    return groups;
}

export function buildGroups(teams, groupCount = 4, randomize = true) {
    const safeCount = Math.max(1, Math.min(groupCount, teams.length || 1));
    const pool = randomize ? shuffleArray(teams) : [...teams];

    const groups = {};
    for (let g = 0; g < safeCount; g++) {
        groups[GROUP_LETTERS[g]] = [];
    }

    pool.forEach((team, index) => {
        const gKey = GROUP_LETTERS[index % safeCount];
        groups[gKey].push({ ...team, group: gKey });
    });

    return groups;
}

export function generateRoundRobinMatches(teams, doubleRound = true, groupPrefix = "") {
    const list = [...teams];
    if (list.length < 2) return [];

    const hasBye = list.length % 2 !== 0;
    if (hasBye) {
        list.push({ id: "BYE", name: "FOLGA", isBye: true });
    }

    const totalTeams = list.length;
    const roundsCount = totalTeams - 1;
    const matchesPerRound = totalTeams / 2;
    const fixtures = [];
    const rotating = [...list];

    for (let r = 0; r < roundsCount; r++) {
        const roundName = groupPrefix
            ? `Grupo ${groupPrefix} • Rodada ${r + 1}`
            : `Rodada ${r + 1}`;

        for (let m = 0; m < matchesPerRound; m++) {
            const t1 = rotating[m];
            const t2 = rotating[totalTeams - 1 - m];

            if (!t1.isBye && !t2.isBye) {
                const swapHomeAway = r % 2 === 1 && m === 0;
                const home = swapHomeAway ? t2 : t1;
                const away = swapHomeAway ? t1 : t2;
                const baseId = groupPrefix
                    ? `grp_${groupPrefix.toLowerCase()}_r${r + 1}_m${m + 1}`
                    : `rr_r${r + 1}_m${m + 1}`;

                fixtures.push({
                    id: baseId,
                    group: groupPrefix || null,
                    round: roundName,
                    leg: 1,
                    homeTeamId: home.id,
                    awayTeamId: away.id,
                    homeName: home.name,
                    awayName: away.name,
                    homeLogo: home.logoUrl || "",
                    awayLogo: away.logoUrl || "",
                    status: "scheduled",
                    liveMatchId: null
                });
            }
        }

        const fixed = rotating[0];
        const rest = rotating.slice(1);
        rest.unshift(rest.pop());
        rotating.splice(0, rotating.length, fixed, ...rest);
    }

    if (doubleRound) {
        const firstLegCount = fixtures.length;
        for (let i = 0; i < firstLegCount; i++) {
            const base = fixtures[i];
            const roundNum = parseInt(String(base.round).split("•").pop().replace(/\D+/g, ""), 10) || 1;
            const voltaRound = groupPrefix
                ? `Grupo ${groupPrefix} • Rodada ${roundNum + roundsCount}`
                : `Rodada ${roundNum + roundsCount}`;

            fixtures.push({
                id: `${base.id}_volta`,
                group: base.group || null,
                round: voltaRound,
                leg: 2,
                homeTeamId: base.awayTeamId,
                awayTeamId: base.homeTeamId,
                homeName: base.awayName,
                awayName: base.homeName,
                homeLogo: base.awayLogo || "",
                awayLogo: base.homeLogo || "",
                status: "scheduled",
                liveMatchId: null
            });
        }
    }

    return fixtures;
}

export function generateGroupMatches(rawGroups = {}, doubleRound = false) {
    const groups = normalizeGroupsStructure(rawGroups, Object.keys(rawGroups).length || 4);
    const allFixtures = [];

    Object.keys(groups).sort().forEach(gKey => {
        const groupTeams = groups[gKey] || [];
        if (groupTeams.length >= 2) {
            allFixtures.push(...generateRoundRobinMatches(groupTeams, doubleRound, gKey));
        }
    });

    return allFixtures;
}

export function generateKnockoutBracket(teams, mode = "sorteio_livre", doubleLeg = false) {
    if (teams.length < 2) return [];

    let pairs = [];

    if (mode === "potes_direcionado") {
        const pot1 = shuffleArray(teams.filter(t => Number(t.pot) === 1));
        const pot2 = shuffleArray(teams.filter(t => Number(t.pot) === 2));
        const others = shuffleArray(teams.filter(t => Number(t.pot) !== 1 && Number(t.pot) !== 2));

        const maxPairs = Math.max(pot1.length, pot2.length);
        for (let i = 0; i < maxPairs; i++) {
            const a = pot1[i] || others.shift();
            const b = pot2[i] || others.shift();
            if (a && b) pairs.push([a, b]);
        }
        while (others.length >= 2) {
            pairs.push([others.shift(), others.shift()]);
        }
    } else if (mode === "espelhado") {
        const half = Math.ceil(teams.length / 2);
        const sideA = teams.slice(0, half);
        const sideB = teams.slice(half);
        const combined = [...sideA, ...sideB];
        for (let i = 0; i + 1 < combined.length; i += 2) {
            pairs.push([combined[i], combined[i + 1]]);
        }
    } else {
        const shuffled = shuffleArray(teams);
        for (let i = 0; i + 1 < shuffled.length; i += 2) {
            pairs.push([shuffled[i], shuffled[i + 1]]);
        }
    }

    const stageLabel = getStageNameByMatchCount(pairs.length);
    const bracketMatches = [];

    pairs.forEach(([home, away], idx) => {
        const matchId = `ko_${stageLabel.toLowerCase().replace(/\s+/g, "_")}_${idx + 1}`;
        bracketMatches.push({
            id: matchId,
            stage: stageLabel,
            round: stageLabel,
            side: idx < pairs.length / 2 ? "A" : "B",
            leg: 1,
            homeTeamId: home.id,
            awayTeamId: away.id,
            homeName: home.name,
            awayName: away.name,
            homeLogo: home.logoUrl || "",
            awayLogo: away.logoUrl || "",
            winnerTeamId: null,
            nextMatchId: null,
            status: "scheduled",
            liveMatchId: null
        });

        if (doubleLeg) {
            bracketMatches.push({
                id: `${matchId}_volta`,
                stage: stageLabel,
                round: `${stageLabel} (Volta)`,
                side: idx < pairs.length / 2 ? "A" : "B",
                leg: 2,
                homeTeamId: away.id,
                awayTeamId: home.id,
                homeName: away.name,
                awayName: home.name,
                homeLogo: away.logoUrl || "",
                awayLogo: home.logoUrl || "",
                winnerTeamId: null,
                nextMatchId: null,
                status: "scheduled",
                liveMatchId: null
            });
        }
    });

    function linkKnockoutMatches(fixtures = []) {
    const leg1Matches = fixtures.filter(fx => Number(fx.leg || 1) === 1);
    if (leg1Matches.length < 2) return fixtures;

    const nextStageLabel = getStageNameByMatchCount(Math.floor(leg1Matches.length / 2));
    const nextMatches = [];

    for (let i = 0; i + 1 < leg1Matches.length; i += 2) {
        const pairIndex = Math.floor(i / 2) + 1;
        const nextId = `ko_auto_${nextStageLabel.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_${pairIndex}`;
        const slotA = "home";
        const slotB = "away";

        const matchA = leg1Matches[i];
        const matchB = leg1Matches[i + 1];

        matchA.nextMatchId = nextId;
        matchA.nextMatchSlot = slotA;
        matchB.nextMatchId = nextId;
        matchB.nextMatchSlot = slotB;

        const leg1VoltaA = fixtures.find(fx => fx.id === `${matchA.id}_volta`);
        const leg1VoltaB = fixtures.find(fx => fx.id === `${matchB.id}_volta`);
        if (leg1VoltaA) {
            leg1VoltaA.nextMatchId = nextId;
            leg1VoltaA.nextMatchSlot = slotA;
        }
        if (leg1VoltaB) {
            leg1VoltaB.nextMatchId = nextId;
            leg1VoltaB.nextMatchSlot = slotB;
        }

        nextMatches.push({
            id: nextId,
            stage: nextStageLabel,
            round: nextStageLabel,
            side: pairIndex <= Math.ceil(leg1Matches.length / 4) ? "A" : "B",
            leg: 1,
            homeTeamId: null,
            awayTeamId: null,
            homeName: `Vencedor ${matchA.homeName} x ${matchA.awayName}`,
            awayName: `Vencedor ${matchB.homeName} x ${matchB.awayName}`,
            homeLogo: "",
            awayLogo: "",
            winnerTeamId: null,
            nextMatchId: null,
            nextMatchSlot: null,
            status: "scheduled",
            liveMatchId: null
        });
    }

    return [...fixtures, ...nextMatches];
}

    return bracketMatches.length >= 2 ? linkKnockoutMatches(bracketMatches) : bracketMatches;
}

export function generateOlympicCrossover(standingsByGroup, doubleLeg = false) {
    const groupKeys = Object.keys(standingsByGroup).sort();
    const pairs = [];

    for (let i = 0; i < groupKeys.length; i += 2) {
        const g1 = groupKeys[i];
        const g2 = groupKeys[i + 1];
        if (!g1 || !g2) continue;

        const firstG1 = standingsByGroup[g1]?.[0];
        const secondG2 = standingsByGroup[g2]?.[1];
        const firstG2 = standingsByGroup[g2]?.[0];
        const secondG1 = standingsByGroup[g1]?.[1];

        if (firstG1 && secondG2) pairs.push([firstG1, secondG2, `${g1}x${g2}`]);
        if (firstG2 && secondG1) pairs.push([firstG2, secondG1, `${g2}x${g1}`]);
    }

    const stageLabel = getStageNameByMatchCount(pairs.length);
    const result = [];

    pairs.forEach(([home, away, tag], idx) => {
        const baseId = `ko_${tag.toLowerCase()}_${idx + 1}`;
        const homeId = home.teamId || home.id || "";
        const awayId = away.teamId || away.id || "";

        result.push({
            id: baseId,
            stage: stageLabel,
            round: `${stageLabel} (${tag})`,
            leg: 1,
            homeTeamId: homeId,
            awayTeamId: awayId,
            homeName: home.name,
            awayName: away.name,
            homeLogo: home.logoUrl || "",
            awayLogo: away.logoUrl || "",
            winnerTeamId: null,
            nextMatchId: null,
            status: "scheduled",
            liveMatchId: null
        });

        if (doubleLeg) {
            result.push({
                id: `${baseId}_volta`,
                stage: stageLabel,
                round: `${stageLabel} (${tag} - Volta)`,
                leg: 2,
                homeTeamId: awayId,
                awayTeamId: homeId,
                homeName: away.name,
                awayName: home.name,
                homeLogo: away.logoUrl || "",
                awayLogo: home.logoUrl || "",
                winnerTeamId: null,
                nextMatchId: null,
                status: "scheduled",
                liveMatchId: null
            });
        }
    });

    function linkKnockoutMatches(fixtures = []) {
    const leg1Matches = fixtures.filter(fx => Number(fx.leg || 1) === 1);
    if (leg1Matches.length < 2) return fixtures;

    const nextStageLabel = getStageNameByMatchCount(Math.floor(leg1Matches.length / 2));
    const nextMatches = [];

    for (let i = 0; i + 1 < leg1Matches.length; i += 2) {
        const pairIndex = Math.floor(i / 2) + 1;
        const nextId = `ko_auto_${nextStageLabel.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_${pairIndex}`;
        const slotA = "home";
        const slotB = "away";

        const matchA = leg1Matches[i];
        const matchB = leg1Matches[i + 1];

        matchA.nextMatchId = nextId;
        matchA.nextMatchSlot = slotA;
        matchB.nextMatchId = nextId;
        matchB.nextMatchSlot = slotB;

        const leg1VoltaA = fixtures.find(fx => fx.id === `${matchA.id}_volta`);
        const leg1VoltaB = fixtures.find(fx => fx.id === `${matchB.id}_volta`);
        if (leg1VoltaA) {
            leg1VoltaA.nextMatchId = nextId;
            leg1VoltaA.nextMatchSlot = slotA;
        }
        if (leg1VoltaB) {
            leg1VoltaB.nextMatchId = nextId;
            leg1VoltaB.nextMatchSlot = slotB;
        }

        nextMatches.push({
            id: nextId,
            stage: nextStageLabel,
            round: nextStageLabel,
            side: pairIndex <= Math.ceil(leg1Matches.length / 4) ? "A" : "B",
            leg: 1,
            homeTeamId: null,
            awayTeamId: null,
            homeName: `Vencedor ${matchA.homeName} x ${matchA.awayName}`,
            awayName: `Vencedor ${matchB.homeName} x ${matchB.awayName}`,
            homeLogo: "",
            awayLogo: "",
            winnerTeamId: null,
            nextMatchId: null,
            nextMatchSlot: null,
            status: "scheduled",
            liveMatchId: null
        });
    }

    return [...fixtures, ...nextMatches];
}

    return result.length >= 2 ? linkKnockoutMatches(result) : result;
}

export function getStageNameByMatchCount(matchCount) {
    if (matchCount <= 1) return "Final";
    if (matchCount === 2) return "Semifinal";
    if (matchCount === 4) return "Quartas de Final";
    if (matchCount === 8) return "Oitavas de Final";
    if (matchCount === 16) return "16-avos de Final";
    return "Fase Eliminatória";
}

export function buildLiveMatchPayload(fixture, homeTeam, awayTeam, designConfig, tournamentMeta = {}) {
    return {
        meta: {
            tournamentId: tournamentMeta.tournamentId || null,
            tournamentName: tournamentMeta.tournamentName || "",
            round: fixture.round || fixture.stage || "",
            fixtureId: fixture.id || null
        },
        config: {
            home: {
                name: homeTeam?.name || fixture.homeName || "CASA",
                shortName: homeTeam?.shortName || (fixture.homeName || "CAS").slice(0, 3).toUpperCase(),
                color1: homeTeam?.color1 || "#3b82f6",
                color2: homeTeam?.color2 || "#ffffff",
                logoUrl: homeTeam?.logoUrl || fixture.homeLogo || "",
                tactic: homeTeam?.tactic || "4-4-2",
                coach: homeTeam?.coach || "",
                players: homeTeam?.players || ""
            },
            away: {
                name: awayTeam?.name || fixture.awayName || "VISITANTE",
                shortName: awayTeam?.shortName || (fixture.awayName || "VIS").slice(0, 3).toUpperCase(),
                color1: awayTeam?.color1 || "#ef4444",
                color2: awayTeam?.color2 || "#ffffff",
                logoUrl: awayTeam?.logoUrl || fixture.awayLogo || "",
                tactic: awayTeam?.tactic || "4-4-2",
                coach: awayTeam?.coach || "",
                players: awayTeam?.players || ""
            },
            design: designConfig || {
                style: "cyber",
                primary: "#1e1b4b",
                secondary: "#0f172a",
                accent: "#f59e0b"
            }
        },
        stats: {
            home: { goals: 0, shotsOn: 0, shotsOff: 0, fouls: 0, corners: 0, yellowCards: 0, redCards: 0 },
            away: { goals: 0, shotsOn: 0, shotsOff: 0, fouls: 0, corners: 0, yellowCards: 0, redCards: 0 }
        },
        timer: {
            seconds: 0,
            isRunning: false,
            period: "1° TEMPO",
            injuryTime: 0,
            showInjury: true
        },
        penalties: {
            home: ["0", "0", "0", "0", "0"],
            away: ["0", "0", "0", "0", "0"],
            currentShot: 0,
            currentTeam: "home"
        },
        overlays: {
            placar: true,
            stats: false,
            lineupHome: false,
            lineupAway: false,
            substitution: false,
            penalties: false,
            endgame: false
        }
    };
}
import { Head, router } from '@inertiajs/react';
import { useEffect, useState, useRef } from 'react';
import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import axios from 'axios';
import { Info, X, ShieldAlert, Coins, Swords, RefreshCw, Fingerprint, Activity, CheckCircle2 } from 'lucide-react';

// --- Types ---
interface GameRoomProps {
    roomId: string;
    nickname: string;
    pusherKey: string;
    pusherCluster: string;
}

interface Player {
    name: string;
    isMe: boolean;
    lives: number;
    lostCards: string[];
    coins: number;
}

interface Card {
    name: string;
    isLost: boolean;
}

declare global {
    interface Window {
        Pusher: any;
        Echo: any;
    }
}

const cardImages: Record<string, string> = {
    'Duke': '/images/Duke.png',
    'Assassin': '/images/Assasin.png',
    'Captain': '/images/Captain.png',
    'Ambassador': '/images/Ambassador.png',
    'Contessa': '/images/Contessa.png',
};

const cardSkills: Record<string, { action: string, counter: string }> = {
    'Duke': { action: 'Tax (+3)', counter: 'Block Foreign Aid' },
    'Assassin': { action: 'Assassinate (-3)', counter: '-' },
    'Captain': { action: 'Steal (+2)', counter: 'Block Steal' },
    'Ambassador': { action: 'Exchange', counter: 'Block Steal' },
    'Contessa': { action: '-', counter: 'Block Assassin' },
};

const CARD_POOL = ["Duke", "Assassin", "Captain", "Ambassador", "Contessa"];

export default function GameRoom({ roomId, nickname, pusherKey, pusherCluster }: GameRoomProps) {
    
    // --- State ---
    const [players, setPlayers] = useState<Player[]>([{ name: nickname, isMe: true, lives: 2, lostCards: [], coins: 2 }]);
    const [myCards, setMyCards] = useState<Card[]>([]);
    const [isGameStarted, setIsGameStarted] = useState(false);
    const [turnIndex, setTurnIndex] = useState(0); 
    
    // UI State
    const [showTargetMenu, setShowTargetMenu] = useState(false);
    const [showGuessMenu, setShowGuessMenu] = useState(false); 
    const [showExchangeMenu, setShowExchangeMenu] = useState(false);
    const [showRules, setShowRules] = useState(false);
    const [pendingAction, setPendingAction] = useState<string | null>(null);
    const [pendingTarget, setPendingTarget] = useState<string | null>(null);
    const [centerNotification, setCenterNotification] = useState<string | null>(null);

    // Logic State
    const [isWaitingChallenge, setIsWaitingChallenge] = useState(false);
    const [currentActionData, setCurrentActionData] = useState<any>(null);
    const [previousActionData, setPreviousActionData] = useState<any>(null);
    const [timer, setTimer] = useState(0);
    const [challengerName, setChallengerName] = useState<string | null>(null);
    const [tempExchangeCards, setTempExchangeCards] = useState<string[]>([]);
    const [selectedExchangeIndices, setSelectedExchangeIndices] = useState<number[]>([]);

    // Reveal & Loss
    const [isRevealMode, setIsRevealMode] = useState(false);
    const [isChoosingLoss, setIsChoosingLoss] = useState(false);
    const [lossReason, setLossReason] = useState<'BUSTED' | 'FALSE_ACCUSATION' | 'ASSASSINATED' | 'COUPED' | 'COUP_CORRECT' | null>(null);
    const [revealedBy, setRevealedBy] = useState<string | null>(null);
    const [winner, setWinner] = useState<string | null>(null);

    // --- REFS ---
    const playersRef = useRef(players);
    const currentActionRef = useRef(currentActionData);
    const previousActionRef = useRef(previousActionData);
    const myCardsRef = useRef(myCards);
    const turnIndexRef = useRef(turnIndex);
    const challengerRef = useRef(challengerName);

    // Sync Refs
    useEffect(() => { playersRef.current = [...players].sort((a, b) => a.name.localeCompare(b.name)); }, [players]);
    useEffect(() => { currentActionRef.current = currentActionData; }, [currentActionData]);
    useEffect(() => { previousActionRef.current = previousActionData; }, [previousActionData]);
    useEffect(() => { myCardsRef.current = myCards; }, [myCards]);
    useEffect(() => { turnIndexRef.current = turnIndex; }, [turnIndex]);
    useEffect(() => { challengerRef.current = challengerName; }, [challengerName]);

    const isEliminated = isGameStarted && myCards.length > 0 && myCards.every(c => c.isLost);
    
    const getMyCoins = () => {
        const me = players.find(p => p.isMe);
        return me ? me.coins : 0;
    };

    // WIN CONDITION CHECKER
    useEffect(() => {
        if (!isGameStarted) return;
        const survivors = players.filter(p => p.lives > 0);
        if (survivors.length === 1 && survivors[0].name !== winner) {
            const finalWinner = survivors[0].name;
            setWinner(finalWinner);
            setIsGameStarted(false);
            if (finalWinner === nickname) {
                axios.post(`/game-over/${roomId}`, { winnerName: finalWinner });
            }
        }
    }, [players, isGameStarted]);

    const updatePlayerCoins = (targetName: string, amount: number) => {
        setPlayers(prev => prev.map(p => {
            if (p.name === targetName) {
                let newCoins = p.coins + amount;
                if (newCoins > 10) newCoins = 10;
                if (newCoins < 0) newCoins = 0;
                return { ...p, coins: newCoins };
            }
            return p;
        }));
    };

    const nextTurn = (lastActorName?: string) => {
        const currentList = playersRef.current;
        if (currentList.length === 0) return;

        let startIndex = turnIndexRef.current;
        if (lastActorName) {
            const found = currentList.findIndex(p => p.name === lastActorName);
            if (found !== -1) startIndex = found;
        }

        let nextIndex = (startIndex + 1) % currentList.length;
        let attempts = 0;
        while (currentList[nextIndex].lives <= 0 && attempts < currentList.length) { 
            nextIndex = (nextIndex + 1) % currentList.length; 
            attempts++; 
        }
        
        setTurnIndex(nextIndex); 
        setChallengerName(null); 
        setPreviousActionData(null); 
        setCurrentActionData(null); 
        setIsWaitingChallenge(false);
        setIsRevealMode(false);
        setIsChoosingLoss(false);
        setShowExchangeMenu(false);
        setTimer(0);
        setTimeout(() => setCenterNotification(null), 2500);
    };

    const processActionEffect = (data: any) => {
        if (!data) return;
        const { actor, action, target } = data;
        
        if (action === 'INCOME') updatePlayerCoins(actor, 1);
        if (action === 'FOREIGN_AID') updatePlayerCoins(actor, 2);
        if (action === 'TAX') updatePlayerCoins(actor, 3);
        if (action === 'STEAL') {
            updatePlayerCoins(actor, 2);
            if (target) updatePlayerCoins(target, -2);
        }
        if (action === 'ASSASSINATE') updatePlayerCoins(actor, -3);

        if (target === nickname && action === 'ASSASSINATE') {
            initiateLossSelection('ASSASSINATED');
            return; // Lock turn because player is choosing loss
        }

        // --- EXCHANGE LOGIC ---
        if (actor === nickname && action === 'EXCHANGE') {
            const activeCards = myCardsRef.current.filter(c => !c.isLost).map(c => c.name);
            const random1 = CARD_POOL[Math.floor(Math.random() * CARD_POOL.length)];
            const random2 = CARD_POOL[Math.floor(Math.random() * CARD_POOL.length)];
            
            setTempExchangeCards([...activeCards, random1, random2]);
            setSelectedExchangeIndices([]);
            setShowExchangeMenu(true);
            setTimer(10); 
            setCenterNotification("Relinking Identity...");
            return; // STOP HERE. nextTurn() will be called in confirmExchangeSelection.
        }

        // General fallback to next turn
        if (action !== 'COUP' && action !== 'ASSASSINATE') {
            nextTurn(actor);
        }
    };

    const confirmExchangeSelection = (forcedIndices?: number[]) => {
        const activeCount = myCards.filter(c => !c.isLost).length;
        const finalIndices = forcedIndices || selectedExchangeIndices;
        
        if (finalIndices.length !== activeCount) return;

        const newActiveCards = finalIndices.map(idx => ({
            name: tempExchangeCards[idx],
            isLost: false
        }));

        setMyCards(prev => {
            const lostCards = prev.filter(c => c.isLost);
            return [...lostCards, ...newActiveCards];
        });

        setShowExchangeMenu(false);
        setTimer(0);
        setCenterNotification("Exchange Complete");
        // PIN: Only move turn AFTER identity relinked
        nextTurn(nickname);
    };

    const handlePlayerLoseLife = (targetName: string, lostCardName: string) => {
        setPlayers(prev => prev.map(p => {
            if (p.name === targetName) {
                return { ...p, lives: Math.max(0, p.lives - 1), lostCards: [...(p.lostCards || []), lostCardName] };
            }
            return p;
        }));
    };

    const removeCard = (cardName: string) => {
        setMyCards(prev => {
            const newState = [...prev];
            const idx = newState.findIndex(c => c.name === cardName && !c.isLost);
            if (idx > -1) newState[idx].isLost = true;
            return newState;
        });
    };

    const exchangeCardsLocal = () => {
        setMyCards(prev => {
            const activeCardsCount = prev.filter(c => !c.isLost).length;
            const newCards = prev.filter(c => c.isLost).map(c => ({...c}));
            for(let i=0; i<activeCardsCount; i++) {
                const randomCard = CARD_POOL[Math.floor(Math.random() * CARD_POOL.length)];
                newCards.push({ name: randomCard, isLost: false });
            }
            return newCards;
        });
    };

    const exchangeSingleCard = (exposedCardName: string) => {
        setMyCards(prev => {
            const idx = prev.findIndex(c => c.name === exposedCardName && !c.isLost);
            if (idx === -1) return prev;
            const newCards = [...prev];
            const randomCard = CARD_POOL[Math.floor(Math.random() * CARD_POOL.length)];
            newCards[idx] = { name: randomCard, isLost: false };
            return newCards;
        });
    };

    const initiateLossSelection = (reason: any) => { 
        setLossReason(reason); 
        setIsChoosingLoss(true); 
        setTimer(10); 
    };

    // ================= LISTENER =================
    useEffect(() => {
        window.Pusher = Pusher;
        window.Echo = new Echo({
            broadcaster: 'pusher',
            key: pusherKey,
            cluster: pusherCluster,
            forceTLS: true,
        });

        const channel = window.Echo.channel(`game.${roomId}`);

        channel.listen('.players.sync', (e: any) => {
            setPlayers(prev => {
                const merged = e.allPlayers.map((name: string) => {
                    const existing = prev.find(p => p.name === name);
                    return existing ? existing : { name, isMe: name === nickname, lives: 2, coins: 2, lostCards: [] };
                });
                return [...merged].sort((a: Player, b: Player) => a.name.localeCompare(b.name));
            });
        });

        channel.listen('.player.joined', (e: any) => {
            setPlayers(prev => {
                if (prev.some(p => p.name === e.nickname)) return prev;
                const newPlayers = [...prev, { name: e.nickname, isMe: false, lives: 2, coins: 2, lostCards: [] }];
                if (prev.length > 0 && prev[0].name === nickname) {
                    setTimeout(() => { axios.post(`/sync-players/${roomId}`, { allPlayers: newPlayers.map(p => p.name) }); }, 500);
                }
                return [...newPlayers].sort((a, b) => a.name.localeCompare(b.name));
            });
        });

        channel.listen('.game.started', (e: any) => {
            const myDistributedCards = e.payload[nickname];
            if (myDistributedCards) {
                setMyCards(myDistributedCards.map((c: string) => ({ name: c, isLost: false })));
                setIsGameStarted(true);
                setTurnIndex(0); setWinner(null); 
                setPlayers(prev => [...prev.map(p => ({ ...p, lives: 2, coins: 2, lostCards: [] }))].sort((a, b) => a.name.localeCompare(b.name)));
            }
        });

        channel.listen('.game.action', (e: any) => {
            const { actor, action, target, guess, originalActor } = e.payload; 
            
            if (action === 'BLOCK') {
                setCenterNotification(`${actor} BLOCKS!`);
                setPreviousActionData(currentActionRef.current);
                setCurrentActionData(e.payload); 
                currentActionRef.current = e.payload;
                setIsWaitingChallenge(true); 
                setTimer(10);
                return;
            }

            if (action === 'COUP') {
                setCenterNotification(`${actor} Coups ${target} guessing ${guess}!`);
                updatePlayerCoins(actor, -7); 
                setCurrentActionData(e.payload);
                currentActionRef.current = e.payload; 
                setPreviousActionData(null);

                if (target === nickname) {
                    const hasGuessedCard = myCardsRef.current.some(c => c.name === guess && !c.isLost);
                    if (hasGuessedCard) {
                        axios.post(`/game-lose-card/${roomId}`, { nickname, card: guess, reason: 'COUP_CORRECT' });
                    } else {
                        axios.post(`/game-action/${roomId}`, { payload: { actor: nickname, action: 'COUP_FAILED', target: actor, originalActor: actor } }); 
                        exchangeCardsLocal(); 
                    }
                }
                return;
            }

            if (action === 'COUP_FAILED') {
                 setCenterNotification(`COUP FAILED! Wrong Guess.`);
                 setIsWaitingChallenge(false);
                 setCurrentActionData(null);
                 setPreviousActionData(null);
                 setTimer(0);
                 setTimeout(() => nextTurn(originalActor), 2500); 
                 return;
            }

            setCenterNotification(`${actor} uses ${action}`);
            if (actor !== nickname) {
                setCurrentActionData(e.payload);
                currentActionRef.current = e.payload; 
                setPreviousActionData(null); 

                if (action === 'INCOME') { 
                    processActionEffect(e.payload); 
                } else { 
                    setIsWaitingChallenge(true); 
                    setTimer(10); 
                }
            }
        });

        channel.listen('.player.challenged', (e: any) => {
            setIsWaitingChallenge(false); 
            const actionData = currentActionRef.current;
            if (actionData) {
                setCenterNotification(`⚠️ ${e.challenger} CHALLENGES ${actionData.actor}!`);
                setRevealedBy(actionData.actor); setChallengerName(e.challenger); setIsRevealMode(true);
                setTimer(10); 
            }
        });

        channel.listen('.card.revealed', (e: any) => {
            const { revealer, card, isLying } = e.payload;
            setIsRevealMode(false); setRevealedBy(null);
            const currentChallenger = challengerRef.current;
            setCenterNotification(`${revealer} reveals ${card}: ${isLying ? 'LIE!' : 'TRUTH!'}`);
            setTimer(0);

            if (isLying) {
                if (revealer === nickname) initiateLossSelection('BUSTED');
            } else {
                if (revealer === nickname) exchangeSingleCard(card);
                if (currentChallenger === nickname) initiateLossSelection('FALSE_ACCUSATION');
            }
        });

        channel.listen('.card.lost', (e: any) => {
            const { player, cardName, reason, actor } = e.payload; 
            handlePlayerLoseLife(player, cardName); 
            if (player === nickname) { 
                removeCard(cardName); 
                setIsChoosingLoss(false); 
                setLossReason(null); 
            }
            
            setCenterNotification(`${player} lost ${cardName}`);
            setTimer(0);
            
            const actionWasBlocked = currentActionRef.current?.action === 'BLOCK';
            const originalAction = previousActionRef.current;
            const currentTurnOwnerName = playersRef.current[turnIndexRef.current]?.name;
            const flowActor = actor || originalAction?.actor || currentActionRef.current?.actor || currentTurnOwnerName;

            if (reason === 'BUSTED' || reason === 'COUP_CORRECT' || reason === 'ASSASSINATED' || reason === 'COUPED') {
                setTimeout(() => nextTurn(flowActor), 1500);
            } 
            else if (reason === 'FALSE_ACCUSATION') {
                if (actionWasBlocked) {
                     setTimeout(() => nextTurn(flowActor), 1500);
                } else {
                     if (currentActionRef.current) {
                         processActionEffect(currentActionRef.current);
                     } else {
                         setTimeout(() => nextTurn(flowActor), 1500);
                     }
                }
            }
        });

        channel.listen('.game.over', (e: any) => { 
            setWinner(e.winnerName); 
            setIsGameStarted(false); 
        });

        const joinTimeout = setTimeout(() => { axios.post(`/game-joined/${roomId}`, { nickname }); }, 1000);
        return () => { clearTimeout(joinTimeout); window.Echo.leave(`game.${roomId}`); };
    }, [roomId, pusherKey, pusherCluster, nickname]); 

    // --- Action Handlers ---
    const sendAction = async (type: string) => { 
        const payload = { actor: nickname, action: type }; 
        await axios.post(`/game-action/${roomId}`, { payload }); 
        
        setCurrentActionData(payload); currentActionRef.current = payload;
        if (type === 'INCOME') { 
            setCenterNotification(`You used ${type}`); processActionEffect(payload); 
        } else { 
            setCenterNotification(`Attempting ${type}...`); setIsWaitingChallenge(true); setTimer(10); setChallengerName(null); 
        }
    };

    const confirmTarget = async (targetName: string) => { 
        if (pendingAction === 'COUP') {
            setPendingTarget(targetName); setShowTargetMenu(false); setShowGuessMenu(true); return;
        }
        const payload = { actor: nickname, action: pendingAction, target: targetName }; 
        await axios.post(`/game-action/${roomId}`, { payload }); 
        setShowTargetMenu(false); 
        setCurrentActionData(payload); currentActionRef.current = payload;
        setCenterNotification(`Attempting ${pendingAction}...`); setIsWaitingChallenge(true); setTimer(10);
    };

    const confirmGuess = async (cardGuess: string) => {
        const payload = { actor: nickname, action: 'COUP', target: pendingTarget, guess: cardGuess };
        setCurrentActionData(payload); currentActionRef.current = payload;
        updatePlayerCoins(nickname, -7); 
        await axios.post(`/game-action/${roomId}`, { payload });
        setShowGuessMenu(false);
        setCenterNotification(`Coup on ${pendingTarget} guessing ${cardGuess}`);
    };
    
    const handleChallenge = () => axios.post(`/game-challenge/${roomId}`, { nickname });
    const handleBlock = () => axios.post(`/game-action/${roomId}`, { payload: { actor: nickname, action: 'BLOCK' } });
    
    const handleCardClick = async (cardName: string) => {
        if (isRevealMode && revealedBy === nickname) {
            const currentAction = currentActionRef.current;
            let required = '';
            
            if (currentAction.action === 'BLOCK') {
                const prev = previousActionRef.current;
                if (prev?.action === 'ASSASSINATE') required = 'Contessa';
                else if (prev?.action === 'FOREIGN_AID') required = 'Duke';
                else if (prev?.action === 'STEAL') required = 'Captain'; 
            } else {
                const requiredRole: Record<string, string> = { 'TAX': 'Duke', 'ASSASSINATE': 'Assassin', 'STEAL': 'Captain', 'EXCHANGE': 'Ambassador' };
                required = requiredRole[currentAction.action];
            }

            let isLying = (required && cardName !== required);
            if (currentAction.action === 'BLOCK' && previousActionRef.current?.action === 'STEAL') {
                 if (cardName === 'Captain' || cardName === 'Ambassador') isLying = false; else isLying = true;
            }
            await axios.post(`/game-reveal/${roomId}`, { payload: { revealer: nickname, card: cardName, isLying } });
        } else if (isChoosingLoss) {
            await axios.post(`/game-lose-card/${roomId}`, { nickname, card: cardName, reason: lossReason });
        }
    };
    
    const startGame = () => {
        let cardPool: string[] = [];
        for(let i=0; i<3; i++) { cardPool = cardPool.concat(["Duke", "Assassin", "Captain", "Ambassador", "Contessa"]); }
        const shuffled = cardPool.sort(() => Math.random() - 0.5);
        const distribution: any = {};
        playersRef.current.forEach((p, i) => distribution[p.name] = [shuffled[i * 2], shuffled[i * 2 + 1]]);
        axios.post(`/start-game/${roomId}`, { payload: distribution });
    };
    
    const initiateTargetAction = (action: string) => { setPendingAction(action); setShowTargetMenu(true); };

    // --- TIMER AUTO RESOLVE ---
    useEffect(() => {
        let interval: any;
        const needsTimer = isWaitingChallenge || showExchangeMenu || isChoosingLoss || (isRevealMode && revealedBy === nickname);

        if (needsTimer && timer > 0) {
            interval = setInterval(() => { setTimer((prev) => prev - 1); }, 1000);
        } else if (needsTimer && timer === 0) {
            if (showExchangeMenu) {
                const activeCount = myCards.filter(c => !c.isLost).length;
                const autoIndices = Array.from({ length: activeCount }, (_, i) => i);
                confirmExchangeSelection(autoIndices);
            } 
            else if (isChoosingLoss) {
                const firstActiveCard = myCards.find(c => !c.isLost);
                if (firstActiveCard) {
                    axios.post(`/game-lose-card/${roomId}`, { nickname, card: firstActiveCard.name, reason: lossReason });
                }
            }
            else if (isRevealMode && revealedBy === nickname) {
                const firstActiveCard = myCards.find(c => !c.isLost);
                if (firstActiveCard) { handleCardClick(firstActiveCard.name); }
            }
            else if (isWaitingChallenge) {
                setIsWaitingChallenge(false);
                if (currentActionData?.action === 'BLOCK') {
                    setCenterNotification('BLOCK SUCCESSFUL');
                    const actorName = previousActionRef.current?.actor || currentActionData.actor; 
                    setPreviousActionData(null); 
                    nextTurn(actorName); 
                } else if (currentActionData) {
                    processActionEffect(currentActionData);
                    setCurrentActionData(null); setCenterNotification("Action Successful");
                }
            }
        }
        return () => clearInterval(interval);
    }, [isWaitingChallenge, showExchangeMenu, isChoosingLoss, isRevealMode, timer]); 

    const myCurrentCoins = getMyCoins();

    return (
        <div className="h-screen bg-[#050505] text-zinc-300 font-mono relative overflow-hidden flex flex-col selection:bg-emerald-500/30">
             <Head title={`INTRIK // Room ${roomId}`} />
             
             {/* --- BACKGROUND --- */}
             <div className="absolute inset-0 z-0">
                <img src="/images/bg2.png" alt="BG" className="w-full h-full object-cover opacity-20 mix-blend-overlay" />
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_0%,#000000_100%)]"></div>
                <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-size-[40px_40px]"></div>
             </div>

            {/* HEADER */}
            <div className="relative z-20 w-full p-4 flex justify-between items-center border-b border-white/5 bg-black/60 backdrop-blur-xl h-16">
                <div className="flex items-center gap-4">
                    <h1 className="text-xl font-black text-white tracking-widest uppercase italic">INTRIK<span className="text-emerald-500">.</span></h1>
                    <button 
                        onClick={() => setShowRules(true)}
                        className="p-2 rounded-xl bg-white/5 border border-white/10 hover:bg-emerald-500/20 hover:border-emerald-500/50 transition-all text-emerald-400 group"
                    >
                        <Info size={18} className="group-hover:rotate-12 transition-transform" />
                    </button>
                </div>
                <div className="bg-zinc-900/50 border border-white/10 px-4 py-1.5 rounded-2xl flex items-center gap-4 shadow-xl">
                    <div className="flex items-center gap-2">
                        <Fingerprint size={14} className="text-zinc-500" />
                        <span className="font-bold text-white text-xs tracking-wider">{nickname}</span>
                    </div>
                    <div className="h-4 w-px bg-white/10"></div>
                    <div className="text-emerald-400 font-black font-mono text-xs">🪙 {myCurrentCoins}/10</div>
                </div>
            </div>

            {/* MAIN AREA */}
            <div className="relative z-10 grow flex flex-col items-center justify-center p-4 text-center">
                {!isGameStarted ? (
                    <div className="space-y-8 animate-in fade-in zoom-in duration-700">
                        <div className="relative inline-block">
                            <h2 className="text-6xl font-black text-zinc-800 uppercase tracking-tighter drop-shadow-2xl">Awaiting Agents</h2>
                            <div className="absolute -bottom-2 left-0 w-full h-1 bg-linear-to-rrom-transparent via-emerald-500 to-transparent opacity-20"></div>
                        </div>
                        <button onClick={startGame} className="group relative bg-white text-black font-black px-12 py-5 rounded-2xl hover:bg-emerald-400 hover:scale-105 transition-all uppercase tracking-[0.3em] text-sm shadow-[0_0_40px_rgba(255,255,255,0.1)]">
                            <span className="relative z-10 flex items-center gap-3">Initialize Mission <Activity size={16}/></span>
                        </button>
                    </div>
                ) : isEliminated ? (
                    <div className="space-y-4 animate-pulse">
                        <div className="text-red-600 font-black text-7xl tracking-tighter uppercase drop-shadow-[0_0_50px_rgba(220,38,38,0.5)] italic">Terminated</div>
                        <p className="text-zinc-600 uppercase tracking-[0.8em] text-xs font-bold">Neural Connection Lost</p>
                    </div>
                ) : (
                    <div className="w-full max-w-3xl flex flex-col items-center gap-8">
                        {centerNotification && !showExchangeMenu && (
                            <div className="animate-in slide-in-from-top-8 fade-in duration-500">
                                <div className="bg-zinc-900/80 backdrop-blur-2xl border border-emerald-500/30 px-12 py-8 rounded-[2.5rem] shadow-2xl ring-1 ring-emerald-500/10 max-w-md">
                                    <h2 className="text-3xl font-black text-white uppercase tracking-tighter italic leading-tight drop-shadow-xl">
                                        {centerNotification}
                                    </h2>
                                </div>
                            </div>
                        )}

                        {(isRevealMode || isChoosingLoss || isWaitingChallenge || showExchangeMenu) && (
                            <div className="space-y-4 flex flex-col items-center">
                                <div className="text-[10rem] leading-none font-black text-transparent bg-clip-text bg-linear-to-b from-white to-zinc-800 drop-shadow-[0_0_50px_rgba(255,255,255,0.1)]">
                                    {timer}
                                </div>
                                <div className={`px-8 py-4 rounded-3xl border backdrop-blur-md animate-pulse ${isChoosingLoss ? 'bg-red-500/10 border-red-500/40' : 'bg-yellow-500/10 border-yellow-500/40'}`}>
                                    <span className={`font-black uppercase tracking-widest ${isChoosingLoss ? 'text-red-500' : 'text-yellow-500'}`}>
                                        {isChoosingLoss ? "Compromised: Select Card to Purge" : "Awaiting Input..."}
                                    </span>
                                </div>
                            </div>
                        )}

                        {isWaitingChallenge && currentActionData?.actor !== nickname && (
                             <div className="flex flex-col md:flex-row justify-center gap-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                 <button onClick={handleChallenge} className="bg-red-600 hover:bg-red-500 text-white font-black py-5 px-10 rounded-2xl uppercase tracking-widest text-xs shadow-2xl shadow-red-900/40 transition-all transform hover:-translate-y-1">
                                     {currentActionData?.action === 'BLOCK' ? 'Challenge Block' : 'Challenge Lie'}
                                 </button>
                                 {currentActionData?.action !== 'BLOCK' && ((currentActionData?.action === 'FOREIGN_AID') || (currentActionData?.action === 'STEAL' && currentActionData?.target === nickname) || (currentActionData?.action === 'ASSASSINATE' && currentActionData?.target === nickname)) && (
                                     <button onClick={handleBlock} className="bg-indigo-600 hover:bg-indigo-500 text-white font-black py-5 px-10 rounded-2xl uppercase tracking-widest text-xs shadow-2xl shadow-indigo-900/40 transition-all transform hover:-translate-y-1 border border-indigo-400/30">
                                         🛡️ Block Action
                                     </button>
                                 )}
                                 {currentActionData?.action === 'BLOCK' && previousActionData?.actor === nickname && (
                                     <button onClick={() => { setCenterNotification('Block Accepted'); nextTurn(previousActionData.actor); }} className="bg-zinc-800 hover:bg-zinc-700 text-white font-black py-5 px-10 rounded-2xl uppercase tracking-widest text-xs transition-all border border-white/5">
                                         Accept Block
                                     </button>
                                 )}
                             </div>
                        )}

                        {!isWaitingChallenge && !isRevealMode && !isChoosingLoss && !showExchangeMenu && (
                            <div className="text-zinc-700 font-black text-2xl uppercase tracking-[0.4em] animate-pulse italic">
                                {players[turnIndex]?.name === nickname ? 
                                    <span className="text-emerald-500 drop-shadow-[0_0_20px_rgba(16,185,129,0.3)] tracking-[0.6em]">Your Turn</span> : 
                                    `Awaiting ${players[turnIndex]?.name}`
                                }
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* EXCHANGE MENU (Bento Overlay) */}
            {showExchangeMenu && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 backdrop-blur-3xl bg-black/80 animate-in fade-in duration-300">
                    <div className="w-full max-w-4xl space-y-8">
                        <div className="text-center space-y-2">
                            <h2 className="text-4xl font-black text-white italic uppercase tracking-tighter">Exchange Protocol</h2>
                            <p className="text-emerald-500 text-xs font-black tracking-[0.3em] uppercase">Select {myCards.filter(c => !c.isLost).length} card(s) to retain</p>
                        </div>
                        
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-8 justify-center">
                            {tempExchangeCards.map((cardName, idx) => {
                                const isSelected = selectedExchangeIndices.includes(idx);
                                const activeCount = myCards.filter(c => !c.isLost).length;
                                const maxSelected = selectedExchangeIndices.length >= activeCount;
                                return (
                                    <button 
                                        key={idx}
                                        onClick={() => {
                                            if (isSelected) {
                                                setSelectedExchangeIndices(prev => prev.filter(i => i !== idx));
                                            } else if (!maxSelected) {
                                                setSelectedExchangeIndices(prev => [...prev, idx]);
                                            }
                                        }}
                                        className={`group relative transition-all duration-500 ${isSelected ? 'scale-110 -translate-y-4' : 'opacity-40 grayscale hover:opacity-100 hover:grayscale-0'}`}
                                    >
                                        <div className={`absolute inset-0 rounded-[2rem] border-2 transition-all z-20 pointer-events-none ${isSelected ? 'border-emerald-500 shadow-[0_0_30px_rgba(16,185,129,0.4)]' : 'border-white/5'}`}></div>
                                        {isSelected && <div className="absolute -top-3 -right-3 bg-emerald-500 text-black p-1.5 rounded-full z-30 shadow-xl"><CheckCircle2 size={20} /></div>}
                                        <img src={cardImages[cardName]} alt={cardName} className="w-full aspect-[2/3] object-cover rounded-[2rem] bg-zinc-900 shadow-2xl" />
                                        <div className="mt-4 text-center">
                                            <span className={`text-[10px] font-black uppercase tracking-widest ${isSelected ? 'text-emerald-400' : 'text-zinc-600'}`}>{cardName}</span>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex justify-center pt-8">
                            <button 
                                onClick={() => confirmExchangeSelection()}
                                disabled={selectedExchangeIndices.length !== myCards.filter(c => !c.isLost).length}
                                className="bg-white text-black font-black px-12 py-5 rounded-2xl hover:bg-emerald-400 hover:scale-105 transition-all uppercase tracking-[0.3em] text-sm disabled:opacity-10 shadow-2xl"
                            >
                                Re-Link Identity
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* BOTTOM UI PANEL */}
            <div className="relative z-20 w-full bg-black/60 backdrop-blur-2xl border-t border-white/5 p-6 pb-10 flex flex-col gap-8 shadow-[0_-20px_50px_rgba(0,0,0,0.5)]">
                {isGameStarted && !isEliminated && (
                    <div className="flex flex-col xl:flex-row items-center justify-center gap-12">
                        {/* MY CARDS */}
                        <div className="flex justify-center gap-6 perspective-1000">
                            {myCards.map((card, i) => (
                                <div key={i} className="group relative">
                                    <button 
                                        disabled={card.isLost || (!isRevealMode && !isChoosingLoss) || (isRevealMode && revealedBy !== nickname)} 
                                        onClick={() => handleCardClick(card.name)} 
                                        className={`relative w-28 md:w-36 aspect-[2/3] rounded-[1.5rem] transition-all duration-700 transform-style-3d shadow-2xl ${
                                            card.isLost ? 'grayscale opacity-30 scale-90' : 
                                            (isRevealMode && revealedBy === nickname) || isChoosingLoss ? 'ring-4 ring-yellow-500 scale-110 -translate-y-6 cursor-pointer shadow-yellow-500/30' : 
                                            'hover:-translate-y-4 hover:rotate-2 hover:shadow-emerald-500/20'
                                        }`}
                                    >
                                        <div className="absolute inset-0 rounded-[1.5rem] border border-white/10 pointer-events-none z-10"></div>
                                        <img src={cardImages[card.name]} alt={card.name} className="w-full h-full object-cover rounded-[1.5rem] bg-zinc-900 shadow-inner" />
                                        {card.isLost && (
                                            <div className="absolute inset-0 bg-black/80 rounded-[1.5rem] flex flex-col items-center justify-center z-20 backdrop-blur-[2px]">
                                                <div className="text-red-600 text-6xl font-black rotate-12 drop-shadow-lg uppercase italic tracking-tighter">Lost</div>
                                            </div>
                                        )}
                                    </button>
                                </div>
                            ))}
                        </div>

                        {/* CONTROLS */}
                        {players[turnIndex]?.name === nickname && !isWaitingChallenge && !isRevealMode && !isChoosingLoss && !showExchangeMenu && (
                            <div className="bg-zinc-900/40 p-3 rounded-[2rem] border border-white/5 shadow-inner w-full max-w-2xl backdrop-blur-md">
                                {showTargetMenu ? (
                                    <div className="p-6 space-y-6 animate-in slide-in-from-bottom-8 fade-in duration-500">
                                        <div className="flex justify-between items-center border-b border-white/5 pb-4">
                                            <span className="text-xs text-zinc-500 uppercase font-black tracking-widest">Select Target Agent</span>
                                            <button onClick={() => setShowTargetMenu(false)} className="text-red-500 hover:text-red-400 text-[10px] font-black uppercase tracking-widest">Abort</button>
                                        </div>
                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                                            {players.filter(p => !p.isMe && p.lives > 0).map(p => (
                                                <button key={p.name} onClick={() => confirmTarget(p.name)} className="bg-white/5 hover:bg-emerald-500 hover:text-black border border-white/10 text-white font-black py-5 rounded-2xl uppercase text-[10px] tracking-[0.2em] transition-all transform hover:scale-105 active:scale-95">
                                                    {p.name}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ) : showGuessMenu ? (
                                    <div className="p-6 space-y-6 animate-in slide-in-from-bottom-8 fade-in duration-500">
                                        <div className="flex justify-between items-center border-b border-white/5 pb-4">
                                            <span className="text-xs text-zinc-500 uppercase font-black tracking-widest italic text-red-500">Neural Guess Required</span>
                                            <button onClick={() => setShowGuessMenu(false)} className="text-zinc-500 hover:text-white text-[10px] font-black uppercase tracking-widest transition-colors">Abort</button>
                                        </div>
                                        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                                            {CARD_POOL.map(card => (
                                                <button key={card} onClick={() => confirmGuess(card)} className="bg-red-950/20 hover:bg-red-600 border border-red-500/30 text-red-100 font-black py-4 rounded-xl uppercase text-[9px] tracking-wider transition-all">
                                                    {card}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-2">
                                        <div className="col-span-full flex items-center gap-4 mb-2">
                                            <div className="h-[1px] grow bg-zinc-800"></div>
                                            <div className="text-[10px] uppercase tracking-[0.4em] text-zinc-600 font-black">Sub-Actions</div>
                                            <div className="h-[1px] grow bg-zinc-800"></div>
                                        </div>
                                        <button onClick={() => sendAction('INCOME')} disabled={myCurrentCoins >= 10} className="bg-zinc-800/50 hover:bg-emerald-500 hover:text-black border border-white/5 text-zinc-300 p-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-20 group">
                                            Income <span className="text-emerald-500 group-hover:text-black ml-1">+1</span>
                                        </button>
                                        <button onClick={() => sendAction('FOREIGN_AID')} disabled={myCurrentCoins >= 10} className="bg-zinc-800/50 hover:bg-emerald-500 hover:text-black border border-white/5 text-zinc-300 p-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-20 group">
                                            Foreign <span className="text-emerald-500 group-hover:text-black ml-1">+2</span>
                                        </button>
                                        <button onClick={() => sendAction('TAX')} disabled={myCurrentCoins >= 10} className="bg-zinc-800/50 hover:bg-emerald-500 hover:text-black border border-white/5 text-zinc-300 p-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-20 group">
                                            Tax <span className="text-emerald-500 group-hover:text-black ml-1">+3</span>
                                        </button>
                                        <button onClick={() => sendAction('EXCHANGE')} disabled={myCurrentCoins >= 10} className="bg-zinc-800/50 hover:bg-blue-500 hover:text-black border border-white/5 text-zinc-300 p-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-20">
                                            Exchange
                                        </button>
                                        <div className="col-span-full flex items-center gap-4 mt-4 mb-2">
                                            <div className="h-[1px] grow bg-zinc-800"></div>
                                            <div className="text-[10px] uppercase tracking-[0.4em] text-red-900/60 font-black">Offensive Action</div>
                                            <div className="h-[1px] grow bg-zinc-800"></div>
                                        </div>
                                        <button onClick={() => initiateTargetAction('STEAL')} disabled={myCurrentCoins >= 10} className="bg-zinc-800/50 hover:bg-blue-500 hover:text-black border border-white/5 text-zinc-300 p-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-20">
                                            Steal
                                        </button>
                                        <button onClick={() => initiateTargetAction('ASSASSINATE')} disabled={myCurrentCoins < 3 || myCurrentCoins >= 10} className="col-span-1 md:col-span-2 bg-zinc-800/50 hover:bg-red-600 hover:text-white border border-white/5 text-red-500 p-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-20">
                                            Assassinate <span className="ml-1 opacity-60">-3</span>
                                        </button>
                                        <button onClick={() => initiateTargetAction('COUP')} disabled={myCurrentCoins < 7} className="bg-red-600 hover:bg-red-500 text-white p-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-20 shadow-[0_0_20px_rgba(220,38,38,0.3)] border border-red-400/30">
                                            Coup <span className="ml-1 opacity-80">-7</span>
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* PLAYERS CAROUSEL */}
                <div className="flex overflow-x-auto gap-5 pb-2 px-6 scrollbar-hide justify-start lg:justify-center">
                    {players.map((player, idx) => (
                        <div key={idx} className={`shrink-0 bg-black/40 border-2 transition-all duration-500 p-4 rounded-[2rem] flex flex-col gap-3 min-w-[160px] relative ${players[turnIndex]?.name === player.name ? 'border-emerald-500 shadow-[0_0_25px_rgba(16,185,129,0.2)] bg-emerald-500/5' : 'border-white/5'} ${player.lives <= 0 ? 'opacity-20 grayscale blur-[0.5px]' : ''}`}>
                            <div className="flex items-center gap-3">
                                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center font-black text-sm border-2 ${player.lives > 0 ? 'bg-zinc-800 border-white/10 text-white' : 'bg-red-900/20 border-red-900 text-red-700'}`}>
                                    {player.name.charAt(0)}
                                </div>
                                <div className="overflow-hidden">
                                    <div className="text-xs font-black text-white truncate flex items-center gap-2 mb-1 tracking-tighter uppercase italic">
                                        {player.name} {player.isMe && <span className="text-[7px] bg-emerald-500 text-black px-1 rounded-sm font-black italic">Me</span>}
                                    </div>
                                    <div className="flex gap-1.5">
                                        {[...Array(2)].map((_, i) => (
                                            <div key={i} className={`w-2 h-2 rounded-full transition-all duration-1000 ${i < player.lives ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,1)]' : 'bg-zinc-800'}`}></div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            <div className="text-[10px] text-yellow-500 font-mono font-black text-center bg-black/50 rounded-xl py-2 border border-white/5 tracking-[0.2em] shadow-inner">
                                🪙 {player.coins}
                            </div>
                            <div className="flex gap-1.5 justify-center h-12">
                                {player.lostCards?.map((cardName, cIdx) => (
                                    <div key={cIdx} className="relative w-8 h-auto">
                                        <img src={cardImages[cardName]} className="w-full h-full object-cover rounded-lg border border-red-500/40 opacity-50 grayscale" />
                                        <div className="absolute inset-0 flex items-center justify-center text-red-500 text-xs font-black">X</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* MODAL RULES */}
            {showRules && (
                <div className="fixed inset-0 z-[150] flex items-center justify-center p-6 animate-in fade-in duration-300">
                    <div className="absolute inset-0 bg-black/95 backdrop-blur-xl" onClick={() => setShowRules(false)}></div>
                    <div className="relative w-full max-w-5xl max-h-[85vh] bg-[#0a0a0a] border border-white/10 rounded-[3rem] shadow-[0_0_100px_rgba(0,0,0,1)] overflow-hidden flex flex-col animate-in zoom-in-95 duration-500">
                        <div className="p-8 border-b border-white/5 flex justify-between items-center bg-white/[0.02]">
                            <div>
                                <h2 className="text-3xl font-black text-white tracking-tighter uppercase italic">Operational Intel</h2>
                                <p className="text-[9px] text-emerald-500 font-black tracking-[0.5em] uppercase mt-1 opacity-70">Neural Link Protocol v2.6.0 // Secure</p>
                            </div>
                            <button onClick={() => setShowRules(false)} className="p-4 rounded-full hover:bg-white/10 transition-colors text-zinc-500 hover:text-white">
                                <X size={28} />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-8 md:p-12 space-y-12 custom-scrollbar">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                <div className="bg-white/[0.03] p-8 rounded-[2rem] border border-white/5 hover:border-emerald-500/30 transition-colors">
                                    <div className="text-emerald-500 mb-6 bg-emerald-500/10 w-fit p-3 rounded-2xl"><Coins size={28} /></div>
                                    <h3 className="font-black text-white mb-4 uppercase text-sm tracking-widest italic">Economy</h3>
                                    <ul className="text-[10px] space-y-3 text-zinc-500 font-bold uppercase tracking-wider leading-relaxed">
                                        <li>• <span className="text-white">Income:</span> +1 Coin (Safe)</li>
                                        <li>• <span className="text-white">Foreign Aid:</span> +2 Coin (Blockable)</li>
                                        <li>• <span className="text-white">Tax:</span> +3 Coin (Requires Duke)</li>
                                    </ul>
                                </div>
                                <div className="bg-white/[0.03] p-8 rounded-[2rem] border border-white/5 hover:border-red-500/30 transition-colors">
                                    <div className="text-red-500 mb-6 bg-red-500/10 w-fit p-3 rounded-2xl"><Swords size={28} /></div>
                                    <h3 className="font-black text-white mb-4 uppercase text-sm tracking-widest italic">Aggression</h3>
                                    <ul className="text-[10px] space-y-3 text-zinc-500 font-bold uppercase tracking-wider leading-relaxed">
                                        <li>• <span className="text-white">Steal:</span> Take 2 from foe (Captain)</li>
                                        <li>• <span className="text-white">Assassinate:</span> Cost 3 to kill (Assassin)</li>
                                        <li>• <span className="text-white">Coup:</span> Cost 7 to Purge (Unblockable)</li>
                                    </ul>
                                </div>
                                <div className="bg-white/[0.03] p-8 rounded-[2rem] border border-white/5 hover:border-blue-500/30 transition-colors">
                                    <div className="text-blue-500 mb-6 bg-blue-500/10 w-fit p-3 rounded-2xl"><RefreshCw size={28} /></div>
                                    <h3 className="font-black text-white mb-4 uppercase text-sm tracking-widest italic">Tactics</h3>
                                    <ul className="text-[10px] space-y-3 text-zinc-500 font-bold uppercase tracking-wider leading-relaxed">
                                        <li>• <span className="text-white">Challenge:</span> Expose a lie to kill foe</li>
                                        <li>• <span className="text-white">Block:</span> Use skills to negate actions</li>
                                        <li>• <span className="text-white">Lying:</span> Encouraged, but high risk</li>
                                    </ul>
                                </div>
                            </div>

                            <div className="space-y-6">
                                <h3 className="text-xs font-black text-zinc-600 uppercase tracking-[0.5em] italic ml-2 text-center md:text-left">Agent Profiles</h3>
                                <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                                    {Object.entries(cardSkills).map(([name, skill]) => (
                                        <div key={name} className="bg-black/60 border border-white/5 p-5 rounded-3xl flex flex-col items-center text-center group hover:border-emerald-500/40 transition-all hover:-translate-y-2">
                                            <div className="w-full aspect-[3/4] bg-zinc-900 rounded-2xl mb-4 overflow-hidden border border-white/5">
                                                <img src={cardImages[name]} alt={name} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 opacity-80" />
                                            </div>
                                            <span className="text-[11px] font-black text-white uppercase italic mb-1">{name}</span>
                                            <span className="text-[8px] text-emerald-500 font-black uppercase tracking-widest">{skill.action}</span>
                                            <div className="mt-3 pt-3 border-t border-white/5 w-full">
                                                <span className="text-[7px] text-zinc-600 uppercase font-black tracking-tighter block mb-1">Counters</span>
                                                <p className="text-[7px] text-zinc-400 font-black uppercase tracking-tight">{skill.counter}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* VICTORY OVERLAY */}
            {winner && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/95 backdrop-blur-2xl animate-in fade-in duration-1000">
                    <div className="relative text-center p-20 w-full max-w-4xl bg-zinc-950/50 border-y-2 border-emerald-500/50 shadow-[0_0_150px_rgba(16,185,129,0.1)]">
                        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.15)_0%,transparent_70%)] opacity-50"></div>
                        <div className="relative z-10">
                            <div className="flex justify-center mb-8 animate-bounce"><ShieldAlert size={64} className="text-emerald-500 drop-shadow-[0_0_15px_rgba(16,185,129,0.5)]" /></div>
                            <h2 className="text-emerald-500 font-black tracking-[1em] text-[10px] mb-6 uppercase italic">Mission Accomplished // Final Survivor</h2>
                            <h1 className="text-8xl md:text-[10rem] font-black text-white mb-8 tracking-tighter italic drop-shadow-[0_0_30px_rgba(255,255,255,0.4)] animate-in slide-in-from-bottom-12 duration-1000">{winner}</h1>
                            <p className="text-zinc-500 tracking-[0.6em] text-[10px] mb-16 uppercase font-black">Control established. All threats neutralized.</p>
                            <button onClick={() => router.visit('/')} className="group relative bg-white text-black font-black px-16 py-6 rounded-full transition-all uppercase tracking-widest text-xs hover:bg-emerald-400 hover:scale-110 active:scale-95 shadow-[0_20px_40px_rgba(0,0,0,0.5)]">
                                Return to Lobby
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <style dangerouslySetInnerHTML={{ __html: `
                .custom-scrollbar::-webkit-scrollbar { width: 5px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.05); border-radius: 10px; }
                .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(16,185,129,0.3); }
                .scrollbar-hide::-webkit-scrollbar { display: none; }
                .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
            `}} />
        </div>
    );
}  
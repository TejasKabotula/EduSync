import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import Card from '../../components/common/Card';
import { Clock, CheckCircle, ArrowRight, BrainCircuit, Youtube, HelpCircle } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../../api/axios';

const QuizAttempt = () => {
    const navigate = useNavigate();
    const { id } = useParams();

    // States
    const [quizData, setQuizData] = useState(null);
    const [loading, setLoading] = useState(true);

    const [currentIdx, setCurrentIdx] = useState(0);
    const [selectedOpt, setSelectedOpt] = useState(null);
    const [answers, setAnswers] = useState([]);

    const [timeLeft, setTimeLeft] = useState(15 * 60); // 15 mins default
    const [questionStartTime, setQuestionStartTime] = useState(Date.now());

    const [submitting, setSubmitting] = useState(false);
    const [result, setResult] = useState(null);
    const answersRef = useRef(answers);
    answersRef.current = answers;

    useEffect(() => {
        const fetchQuiz = async () => {
            try {
                const res = await api.get(`/api/quiz/${id}/attempt`);
                setQuizData(res.data);
                const totalTime = res.data.questions ? res.data.questions.length * 120 : 15 * 60;
                setTimeLeft(totalTime);
            } catch (error) {
                console.error(error);
                navigate('/student/dashboard');
            } finally {
                setLoading(false);
            }
        };
        fetchQuiz();
    }, [id, navigate]);

    useEffect(() => {
        if (loading || result) return;
        const timer = setInterval(() => setTimeLeft((prev) => {
            if (prev <= 1) {
                clearInterval(timer);
                handleSubmit(true, answersRef.current);
                return 0;
            }
            return prev > 0 ? prev - 1 : 0;
        }), 1000);
        return () => clearInterval(timer);
    }, [loading, result, quizData]);

    const formatTime = (seconds) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    const handleNext = () => {
        if (!selectedOpt) return;

        const timeSpent = Math.floor((Date.now() - questionStartTime) / 1000);

        const newAnswer = {
            questionId: quizData.questions[currentIdx]._id,
            selectedOptionText: selectedOpt,
            timeSpent
        };

        const updatedAnswers = [...answers, newAnswer];
        setAnswers(updatedAnswers);
        setSelectedOpt(null);
        setQuestionStartTime(Date.now());

        if (currentIdx < quizData.questions.length - 1) {
            setCurrentIdx(currentIdx + 1);
        } else {
            handleSubmit(false, updatedAnswers);
        }
    };

    const handleSubmit = async (autoSubmit = false, finalAnswers = answers) => {
        setSubmitting(true);
        try {
            const totalTimeRaw = quizData.questions ? quizData.questions.length * 120 : 15 * 60;
            const res = await api.post(`/api/quiz/${id}/submit`, {
                timeTakenSeconds: totalTimeRaw - timeLeft,
                answers: finalAnswers
            });

            const evalData = res.data;
            setResult({
                score: evalData.marksAssigned,
                max: quizData.questions.length,
                accuracy: evalData.accuracyPercentage,
                weakNodes: evalData.weakNodesDetected || [],
                recommendations: evalData.recommendations || [],
                timeTaken: totalTimeRaw - timeLeft
            });
        } catch (error) {
            console.error(error);
            alert("Error submitting quiz.");
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) return <div className="h-screen flex items-center justify-center text-text-primary">Loading Quiz...</div>;
    if (!quizData) return <div className="h-screen flex items-center justify-center text-danger">Failed to load quiz.</div>;

    if (result) {
        return (
            <div className="min-h-screen bg-surface-base p-6 md:p-12 text-text-primary">
                <div className="max-w-6xl mx-auto space-y-8">

                    <div className="text-center space-y-4">
                        <div className={`w-24 h-24 mx-auto rounded-full flex items-center justify-center shadow-lg ${result.accuracy >= 60 ? 'bg-success/20 text-success' : 'bg-danger/20 text-danger'}`}>
                            {result.accuracy >= 60 ? <CheckCircle className="w-12 h-12" /> : <HelpCircle className="w-12 h-12" />}
                        </div>
                        <h2 className="text-4xl font-heading font-bold text-text-primary">Quiz Evaluation Complete</h2>
                        <p className="text-text-secondary text-lg">Detailed breakdown of your performance and ai-driven recommendations.</p>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
                        {/* Left Column: Performance Stats */}
                        <div className="lg:col-span-1 space-y-6">
                            <Card className="p-8 space-y-6 shadow-xl border-border-base bg-surface-alt/40">
                                <h3 className="text-xl font-bold border-b border-border-base pb-4">Performance Overview</h3>

                                <div className="space-y-4">
                                    <div className="flex justify-between items-center text-lg">
                                        <span className="text-text-secondary">Time Taken</span>
                                        <span className="font-semibold">{formatTime(result.timeTaken)}</span>
                                    </div>
                                    <div className="flex justify-between items-center text-lg">
                                        <span className="text-text-secondary">Accuracy</span>
                                        <span className={`font-bold ${result.accuracy >= 60 ? 'text-success' : 'text-danger'}`}>{Math.round(result.accuracy)}%</span>
                                    </div>
                                    <div className="h-px bg-border-base w-full my-4" />
                                    <div className="flex justify-between items-center text-xl pb-2">
                                        <span className="font-bold text-primary">Marks Assigned</span>
                                        <span className="font-bold text-primary-hover bg-primary/10 px-4 py-2 rounded-xl border border-primary/20">{result.score.toFixed(1)} Pts</span>
                                    </div>
                                </div>
                                <button onClick={() => navigate('/student/dashboard')} className="w-full mt-8 px-6 py-4 bg-primary text-text-inverse rounded-xl shadow-[0_0_20px_rgba(var(--color-primary),0.3)] font-bold hover:bg-primary-hover hover:-translate-y-1 hover:shadow-[0_0_30px_rgba(var(--color-primary),0.5)] transition-all flex items-center justify-center gap-2">
                                    Return to Dashboard <ArrowRight className="w-5 h-5" />
                                </button>
                            </Card>

                            {result.weakNodes && result.weakNodes.length > 0 && (
                                <Card className="p-6 border-danger/30 bg-danger/5 shadow-md">
                                    <h4 className="flex items-center gap-3 text-lg font-bold text-danger mb-4">
                                        <BrainCircuit className="w-5 h-5" /> Critical Weaknesses
                                    </h4>
                                    <ul className="text-base text-text-secondary list-disc pl-6 space-y-2">
                                        {Array.from(new Set(result.weakNodes)).map((w, i) => <li key={i} className="capitalize">{w}</li>)}
                                    </ul>
                                </Card>
                            )}
                        </div>

                        {/* Right Column: AI Recommendations */}
                        <div className="lg:col-span-2 space-y-6">
                            {(result.recommendations && result.recommendations.length > 0) ? (
                                <Card className="p-8 shadow-xl border-border-base bg-surface-alt/40 border-t-4 border-t-primary">
                                    <div className="flex items-center gap-3 mb-8">
                                        <Youtube className="w-8 h-8 text-primary shadow-[0_0_15px_rgba(var(--color-primary),0.5)] rounded-full" />
                                        <div>
                                            <h3 className="text-2xl font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">AI Learning Path</h3>
                                            <p className="text-text-secondary text-sm">Curated video content targeted specifically at your weak areas.</p>
                                        </div>
                                    </div>

                                    <div className="space-y-8">
                                        {result.recommendations.map((rec, i) => (
                                            <div key={i} className="flex flex-col gap-4 relative">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-2 h-2 rounded-full bg-primary" />
                                                    <h4 className="text-xl font-bold text-text-primary capitalize tracking-tight">Master: {rec.topic}</h4>
                                                </div>

                                                {rec.videos && rec.videos.length > 0 ? (
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                                                        {rec.videos.slice(0, 3).map((vid, j) => (
                                                            <a key={j} href={`https://youtube.com/watch?v=${vid.videoId}`} target="_blank" rel="noreferrer" className="flex flex-col bg-surface border border-border-base hover:border-primary/60 rounded-2xl overflow-hidden transition-all duration-300 hover:shadow-xl hover:-translate-y-2 group cursor-pointer bg-surface-alt/60">
                                                                <div className="relative aspect-video w-full overflow-hidden bg-black/50">
                                                                    <img src={`https://img.youtube.com/vi/${vid.videoId}/mqdefault.jpg`} alt={vid.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                                                                    <div className="absolute bottom-2 right-2 bg-black/80 text-white text-xs font-medium px-2 py-1 rounded-md backdrop-blur-sm">
                                                                        {vid.durationMinutes} min
                                                                    </div>
                                                                    <div className="absolute inset-0 bg-primary/0 group-hover:bg-primary/20 transition-colors duration-300 flex items-center justify-center">
                                                                        <div className="w-12 h-12 rounded-full bg-white/90 text-primary flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity transform scale-75 group-hover:scale-100 duration-300 shadow-lg">
                                                                            <Youtube className="w-6 h-6 ml-1" />
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                                <div className="p-5 flex flex-col flex-grow">
                                                                    <h5 className="font-bold text-text-primary line-clamp-2 leading-snug group-hover:text-primary transition-colors mb-3">
                                                                        {vid.title}
                                                                    </h5>
                                                                    <div className="mt-auto flex justify-between items-center text-sm text-text-muted border-t border-border-base pt-3">
                                                                        <span className="font-medium truncate max-w-[120px]">{vid.channelTitle}</span>
                                                                        <span className="text-xs bg-surface-hover px-2 py-1 rounded-full">{Math.floor(vid.viewCount / 1000)}K views</span>
                                                                    </div>
                                                                </div>
                                                            </a>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <div className="p-6 bg-surface-alt rounded-2xl border border-border-base border-dashed text-text-muted text-center italic">
                                                        No curated videos available right now.
                                                    </div>
                                                )}

                                                {/* Connecting line between topics (except last) */}
                                                {i !== result.recommendations.length - 1 && (
                                                    <div className="absolute left-[3px] top-10 bottom-[-2rem] w-[2px] bg-border-base/50" />
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </Card>
                            ) : result.weakNodes && result.weakNodes.length > 0 ? (
                                <Card className="p-8 shadow-xl border-border-base bg-surface-alt/40 border-t-4 border-t-primary">
                                    <div className="flex items-center gap-3 mb-6">
                                        <Youtube className="w-8 h-8 text-primary" />
                                        <h3 className="text-2xl font-bold">Concept Search</h3>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        {Array.from(new Set(result.weakNodes)).map((w, i) => (
                                            <a key={i} href={`https://www.youtube.com/results?search_query=${encodeURIComponent("Learn " + w + " explanation")}`} target="_blank" rel="noreferrer" className="flex items-center justify-between p-4 bg-surface hover:bg-primary/5 border border-border-base hover:border-primary/30 rounded-xl transition-all group">
                                                <div className="flex flex-col">
                                                    <span className="text-sm text-text-secondary mb-1">Search YouTube for</span>
                                                    <span className="font-bold text-text-primary capitalize group-hover:text-primary transition-colors">{w}</span>
                                                </div>
                                                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-colors">
                                                    <ArrowRight className="w-5 h-5 transform group-hover:translate-x-1 transition-transform" />
                                                </div>
                                            </a>
                                        ))}
                                    </div>
                                </Card>
                            ) : null}
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    const currentQ = quizData.questions[currentIdx];

    return (
        <div className="p-8 max-w-4xl mx-auto min-h-screen relative">
            <div className="flex justify-between items-center mb-8 relative z-10">
                <div>
                    <h1 className="text-2xl font-heading font-bold text-text-primary max-w-xl truncate">{quizData.title}</h1>
                    <p className="text-text-secondary text-sm">Question {currentIdx + 1} of {quizData.questions.length}</p>
                </div>
                <div className="flex items-center gap-2 text-primary font-mono text-xl bg-primary/10 px-4 py-2 rounded-xl backdrop-blur-md border border-primary/20">
                    <Clock className="w-5 h-5" />
                    {formatTime(timeLeft)}
                </div>
            </div>

            <motion.div
                key={currentIdx}
                initial={{ x: 20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ duration: 0.3 }}
                className="relative z-10"
            >
                <Card className="mb-6 relative overflow-hidden bg-surface-base">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 blur-[80px] rounded-full pointer-events-none" />

                    <h3 className="text-xl text-text-primary font-medium mb-8 leading-relaxed relative z-10">
                        {currentQ.questionText}
                    </h3>

                    <div className="space-y-4 relative z-10">
                        {currentQ.options.map((opt, i) => (
                            <button
                                key={i}
                                onClick={() => setSelectedOpt(opt)}
                                className={`w-full text-left p-4 rounded-xl border transition-all flex items-center gap-4 ${selectedOpt === opt
                                    ? 'border-primary bg-primary/10 text-primary shadow-lg'
                                    : 'border-border-base bg-surface-alt text-text-secondary hover:border-primary/50 hover:bg-surface-hover'
                                    }`}
                            >
                                <div className={`w-6 h-6 rounded-full border flex flex-shrink-0 items-center justify-center text-xs font-bold transition-colors ${selectedOpt === opt ? 'border-primary bg-primary text-white' : 'border-border-base text-text-secondary'
                                    }`}>
                                    {String.fromCharCode(65 + i)}
                                </div>
                                <span>{opt}</span>
                            </button>
                        ))}
                    </div>
                </Card>

                <div className="flex justify-end mt-8">
                    <button
                        onClick={handleNext}
                        disabled={!selectedOpt || submitting}
                        className="flex items-center gap-2 px-6 py-3 bg-primary text-text-inverse rounded-xl font-semibold hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {submitting ? 'Evaluating...' : currentIdx === quizData.questions.length - 1 ? 'Submit Assignment' : 'Next Question'}
                        {!submitting && <ArrowRight className="w-4 h-4" />}
                    </button>
                </div>
            </motion.div>
        </div>
    );
};

export default QuizAttempt;

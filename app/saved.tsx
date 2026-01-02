import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useNavigation } from 'expo-router';
import React, { useCallback, useLayoutEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import Markdown from 'react-native-markdown-display';
import { SafeAreaView } from 'react-native-safe-area-context';

const API_URL = 'https://apifreellm.com/api/chat';
const SAVED_KEY = '@saved_responses';

type SavedResponse = {
    id: string;
    query: string;
    response: string;
    timestamp: number;
    lastScore?: number;
};

export default function SavedResponsesScreen() {
    const [savedResponses, setSavedResponses] = useState<SavedResponse[]>([]);
    const [selectedResponse, setSelectedResponse] = useState<SavedResponse | null>(null);
    const [isQuizMode, setIsQuizMode] = useState(false);
    const [quizQuestions, setQuizQuestions] = useState<{ q: string, a: string }[]>([]);
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
    const [userAnswer, setUserAnswer] = useState('');
    const [showCorrectAnswer, setShowCorrectAnswer] = useState(false);
    const [quizLoading, setQuizLoading] = useState(false);
    const [quizScore, setQuizScore] = useState(0);

    const colorScheme = useColorScheme();
    const theme = Colors[colorScheme ?? 'light'];
    const isDark = colorScheme === 'dark';
    const navigation = useNavigation();

    const clearSaved = async () => {
        Alert.alert(
            "Clear Saved Responses",
            "Are you sure you want to delete all saved items? This cannot be undone.",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Delete All",
                    style: "destructive",
                    onPress: async () => {
                        try {
                            await AsyncStorage.removeItem(SAVED_KEY);
                            setSavedResponses([]);
                        } catch (error) {
                            console.error('Failed to clear saved responses', error);
                        }
                    }
                }
            ]
        );
    };

    useLayoutEffect(() => {
        navigation.setOptions({
            headerRight: () => (!selectedResponse && !isQuizMode && savedResponses.length > 0 ? (
                <TouchableOpacity
                    onPress={clearSaved}
                    style={styles.headerRightButton}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Text style={styles.clearText}>Clear</Text>
                </TouchableOpacity>
            ) : null),
        });
    }, [navigation, selectedResponse, isQuizMode, savedResponses.length]);

    const normalizeText = (text: string) => {
        return text.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
    };

    const checkPartialMatch = (user: string, correct: string) => {
        const uNorm = normalizeText(user);
        const cNorm = normalizeText(correct);
        if (!uNorm) return false;

        const uWords = uNorm.split(/\s+/).filter(w => w.length > 2);
        const cWords = cNorm.split(/\s+/).filter(w => w.length > 2);

        if (cWords.length === 0) return uNorm.includes(cNorm);

        // Calculate how many key words from the correct answer are in the user's answer
        let matchCount = 0;
        cWords.forEach(kw => {
            if (uNorm.includes(kw)) matchCount++;
        });

        const matchRatio = matchCount / cWords.length;
        return matchRatio >= 0.3; // 30% overlap is considered a partial match for full points
    };

    const startQuiz = async () => {
        if (!selectedResponse) return;
        setQuizLoading(true);
        try {
            const response = await fetch(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    message: `Generate exactly 10 questions and correct answers for below text: ${selectedResponse.response}. Format each pair strictly as 'Q: [Question]' followed by 'A: [Answer]'.`
                }),
            });
            const data = await response.json();
            if (data.status === 'success' && data.response) {
                const text = data.response;
                const matches = [...text.matchAll(/Q:\s*(.*?)\s*A:\s*(.*?)(?=Q:|$)/gs)];
                const parsed = matches.map(m => ({ q: m[1].trim(), a: m[2].trim() }));

                if (parsed.length > 0) {
                    setQuizQuestions(parsed);
                    setCurrentQuestionIndex(0);
                    setQuizScore(0);
                    setIsQuizMode(true);
                    setUserAnswer('');
                    setShowCorrectAnswer(false);
                } else {
                    Alert.alert("Error", "Could not format quiz questions. Please try again.");
                }
            } else {
                Alert.alert("Error", "Failed to generate quiz. Please try again.");
            }
        } catch (error) {
            console.error('Quiz error:', error);
            Alert.alert("Error", "Network error. Please check your connection.");
        } finally {
            setQuizLoading(false);
        }
    };

    const handleCheckAnswer = () => {
        const isMatch = checkPartialMatch(userAnswer, quizQuestions[currentQuestionIndex].a);
        if (isMatch) {
            setQuizScore(prev => prev + 1);
        }
        setShowCorrectAnswer(true);
    };

    const persistQuizResult = async (score: number) => {
        if (!selectedResponse) return;
        try {
            const data = await AsyncStorage.getItem(SAVED_KEY);
            if (data) {
                const parsed: SavedResponse[] = JSON.parse(data);
                const updated = parsed.map(item =>
                    item.id === selectedResponse.id ? { ...item, lastScore: score } : item
                );
                await AsyncStorage.setItem(SAVED_KEY, JSON.stringify(updated));
                setSavedResponses(updated.sort((a, b) => b.timestamp - a.timestamp));
            }
        } catch (error) {
            console.error('Failed to persist quiz result', error);
        }
    };

    const handleBack = () => {
        if (isQuizMode) {
            setIsQuizMode(false);
            setQuizQuestions([]);
        } else {
            setSelectedResponse(null);
        }
    };

    const loadSavedData = async () => {
        try {
            const data = await AsyncStorage.getItem(SAVED_KEY);
            if (data) {
                const parsed = JSON.parse(data);
                setSavedResponses(parsed.sort((a: SavedResponse, b: SavedResponse) => b.timestamp - a.timestamp));
            } else {
                setSavedResponses([]);
            }
        } catch (error) {
            console.error('Failed to load saved responses', error);
        }
    };

    useFocusEffect(
        useCallback(() => {
            loadSavedData();
        }, [])
    );

    const renderItem = ({ item }: { item: SavedResponse }) => (
        <TouchableOpacity
            style={[
                styles.itemCard,
                {
                    backgroundColor: isDark ? '#2C2C2E' : '#FFFFFF',
                    borderBottomColor: isDark ? '#3A3A3C' : '#E5E5EA',
                },
            ]}
            onPress={() => setSelectedResponse(item)}
        >
            <View style={styles.itemHeader}>
                <View style={{ flex: 1 }}>
                    <Text style={[styles.itemTitle, { color: theme.text }]} numberOfLines={2}>
                        {item.query}
                    </Text>
                    <View style={styles.itemMeta}>
                        <Text style={[styles.itemDate, { color: isDark ? '#8E8E93' : '#636366' }]}>
                            {new Date(item.timestamp).toLocaleDateString()}
                        </Text>
                        {item.lastScore !== undefined && (
                            <View style={[styles.scoreBadge, { backgroundColor: item.lastScore >= 7 ? 'rgba(76, 175, 80, 0.1)' : 'rgba(255, 149, 0, 0.1)' }]}>
                                <Text style={[styles.scoreBadgeText, { color: item.lastScore >= 7 ? '#4CAF50' : '#FF9500' }]}>
                                    Last Score: {item.lastScore}/10
                                </Text>
                            </View>
                        )}
                    </View>
                </View>
                <Ionicons name="chevron-forward" size={20} color={isDark ? '#8E8E93' : '#636366'} />
            </View>
        </TouchableOpacity>
    );

    if (selectedResponse) {
        if (isQuizMode && quizQuestions.length > 0) {
            const currentQ = quizQuestions[currentQuestionIndex];
            const isLastQuestion = currentQuestionIndex === quizQuestions.length - 1;

            return (
                <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['bottom', 'left', 'right']}>
                    <View style={styles.detailHeader}>
                        <TouchableOpacity onPress={handleBack} style={styles.backButton}>
                            <Ionicons name="arrow-back" size={24} color={theme.tint} />
                            <Text style={[styles.backText, { color: theme.tint }]}>End Quiz</Text>
                        </TouchableOpacity>
                        <View style={styles.quizProgressHeader}>
                            <Text style={[styles.detailTitle, { color: theme.text }]} numberOfLines={1}>
                                Q {currentQuestionIndex + 1}/{quizQuestions.length}
                            </Text>
                            <Text style={[styles.scoreTracker, { color: theme.tint }]}>Score: {quizScore}</Text>
                        </View>
                    </View>

                    <KeyboardAvoidingView
                        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                        style={{ flex: 1 }}
                        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
                    >
                        <ScrollView contentContainerStyle={styles.quizContainer} showsVerticalScrollIndicator={false}>
                            <View style={[styles.questionCard, { backgroundColor: isDark ? '#1C1C1E' : '#F2F2F7' }]}>
                                <Text style={[styles.questionText, { color: theme.text }]}>{currentQ.q}</Text>
                            </View>

                            <View style={styles.answerSection}>
                                <Text style={[styles.inputLabel, { color: isDark ? '#8E8E93' : '#636366' }]}>YOUR ANSWER</Text>
                                <TextInput
                                    style={[styles.answerInput, {
                                        color: theme.text,
                                        backgroundColor: isDark ? '#2C2C2E' : '#FFFFFF',
                                        borderColor: isDark ? '#3A3A3C' : '#E5E5EA',
                                    }]}
                                    placeholder="Type your answer here..."
                                    placeholderTextColor="#A1A1A1"
                                    value={userAnswer}
                                    onChangeText={setUserAnswer}
                                    multiline
                                    editable={!showCorrectAnswer}
                                />

                                {showCorrectAnswer && (
                                    <View style={[styles.correctAnswerCard, { backgroundColor: isDark ? '#1C1C1E' : '#E8F5E9' }]}>
                                        <Text style={[styles.correctAnswerLabel, { color: '#4CAF50' }]}>CORRECT ANSWER</Text>
                                        <Text style={[styles.correctAnswerText, { color: theme.text }]}>{currentQ.a}</Text>
                                        <Text style={[styles.matchStatus, { color: checkPartialMatch(userAnswer, currentQ.a) ? '#4CAF50' : '#FF3B30', marginTop: 8, fontWeight: 'bold' }]}>
                                            {checkPartialMatch(userAnswer, currentQ.a) ? '✓ Correct (Partial Match)' : '✗ Keep learning!'}
                                        </Text>
                                    </View>
                                )}
                            </View>

                            <View style={styles.quizActions}>
                                {!showCorrectAnswer ? (
                                    <TouchableOpacity
                                        style={[styles.actionButton, { backgroundColor: theme.background }]}
                                        onPress={handleCheckAnswer}
                                    >
                                        <Text style={styles.actionButtonText}>Check Answer</Text>
                                    </TouchableOpacity>
                                ) : (
                                    !isLastQuestion ? (
                                        <TouchableOpacity
                                            style={[styles.actionButton, { backgroundColor: theme.background }]}
                                            onPress={() => {
                                                setCurrentQuestionIndex(prev => prev + 1);
                                                setUserAnswer('');
                                                setShowCorrectAnswer(false);
                                            }}
                                        >
                                            <Text style={styles.actionButtonText}>Next Question</Text>
                                            <Ionicons name="arrow-forward" size={20} color="#FFF" style={{ marginLeft: 8 }} />
                                        </TouchableOpacity>
                                    ) : (
                                        <TouchableOpacity
                                            style={[styles.actionButton, { backgroundColor: '#4CAF50' }]}
                                            onPress={async () => {
                                                await persistQuizResult(quizScore);
                                                Alert.alert("Quiz Finished!", `Your final score is ${quizScore}/10`, [
                                                    { text: "Awesome", onPress: handleBack }
                                                ]);
                                            }}
                                        >
                                            <Text style={styles.actionButtonText}>Finish Quiz</Text>
                                            <Ionicons name="checkmark-circle" size={20} color="#FFF" style={{ marginLeft: 8 }} />
                                        </TouchableOpacity>
                                    )
                                )}
                            </View>
                        </ScrollView>
                    </KeyboardAvoidingView>
                </SafeAreaView>
            );
        }

        return (
            <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['bottom', 'left', 'right']}>
                <View style={styles.detailHeader}>
                    <TouchableOpacity onPress={handleBack} style={styles.backButton}>
                        <Ionicons name="arrow-back" size={24} color={theme.tint} />
                        <Text style={[styles.backText, { color: theme.tint }]}>Back</Text>
                    </TouchableOpacity>
                    <Text style={[styles.detailTitle, { color: theme.text }]} numberOfLines={1}>
                        Detail
                    </Text>
                </View>

                <ScrollView contentContainerStyle={styles.detailScrollContent} showsVerticalScrollIndicator={false}>
                    <Text style={[styles.detailQuery, { color: theme.text }]}>
                        "{selectedResponse.query}"
                    </Text>

                    <View style={[styles.separator, { backgroundColor: isDark ? '#3A3A3C' : '#E5E5EA' }]} />

                    <Markdown
                        style={{
                            body: { color: theme.text, fontSize: 16, lineHeight: 24 },
                            heading1: { color: theme.text, marginBottom: 10 },
                            heading2: { color: theme.text, marginBottom: 8 },
                            strong: { color: theme.text, fontWeight: 'bold' },
                            bullet_list: { marginBottom: 10 },
                        }}
                    >
                        {selectedResponse.response}
                    </Markdown>

                    <TouchableOpacity
                        style={[styles.quizButton, {
                            backgroundColor: isDark ? '#1C1C1E' : '#F2F2F7',
                            marginTop: 30,
                            borderColor: isDark ? '#3A3A3C' : '#E5E5EA',
                            borderWidth: 1
                        }]}
                        onPress={startQuiz}
                        disabled={quizLoading}
                    >
                        {quizLoading ? (
                            <ActivityIndicator color={theme.tint} />
                        ) : (
                            <>
                                <Ionicons name="school" size={24} color="#f60303ff" />
                                <Text style={[styles.quizButtonText, { color: theme.text }]}>
                                    {selectedResponse.lastScore !== undefined ? 'Play Quiz Again' : 'Play Quiz'}
                                </Text>
                            </>
                        )}
                    </TouchableOpacity>
                </ScrollView>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['bottom', 'left', 'right']}>
            <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

            {savedResponses.length === 0 ? (
                <View style={styles.emptyContainer}>
                    <Ionicons name="bookmark-outline" size={64} color={isDark ? '#3A3A3C' : '#E5E5EA'} />
                    <Text style={[styles.emptyText, { color: isDark ? '#8E8E93' : '#636366' }]}>
                        No saved responses yet
                    </Text>
                </View>
            ) : (
                <FlatList
                    data={savedResponses}
                    renderItem={renderItem}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.listContent}
                />
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    listContent: {
        paddingVertical: 10,
    },
    itemCard: {
        padding: 16,
        borderBottomWidth: 1,
    },
    itemHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    itemTitle: {
        fontSize: 16,
        fontWeight: '600',
        marginBottom: 4,
    },
    itemMeta: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    itemDate: {
        fontSize: 12,
    },
    scoreBadge: {
        marginLeft: 12,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 10,
    },
    scoreBadgeText: {
        fontSize: 11,
        fontWeight: '700',
    },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyText: {
        marginTop: 10,
        fontSize: 16,
    },
    detailHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(0,0,0,0.05)',
    },
    detailTitle: {
        flex: 1,
        textAlign: 'center',
        fontSize: 18,
        fontWeight: '600',
    },
    quizProgressHeader: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 40,
    },
    scoreTracker: {
        fontSize: 14,
        fontWeight: '700',
        marginLeft: 10,
    },
    backButton: {
        flexDirection: 'row',
        alignItems: 'center',
        minWidth: 80,
    },
    backText: {
        fontSize: 17,
        marginLeft: 4,
    },
    detailQuery: {
        fontSize: 20,
        fontWeight: 'bold',
        fontStyle: 'italic',
        marginBottom: 15,
    },
    quizButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 16,
        borderRadius: 16,
        elevation: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
    },
    quizButtonText: {
        fontSize: 18,
        fontWeight: 'bold',
        marginLeft: 10,
    },
    detailScrollContent: {
        padding: 20,
        paddingBottom: 60,
    },
    headerRightButton: {
        marginRight: 16,
        padding: 4,
    },
    clearText: {
        color: '#FF3B30',
        fontSize: 16,
        fontWeight: '700',
    },
    separator: {
        height: 1,
        width: '100%',
        marginBottom: 20,
    },
    quizContainer: {
        padding: 20,
        paddingBottom: 40,
    },
    questionCard: {
        padding: 24,
        borderRadius: 20,
        marginBottom: 24,
        minHeight: 120,
        justifyContent: 'center',
        elevation: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
    },
    questionText: {
        fontSize: 20,
        fontWeight: '700',
        lineHeight: 28,
        textAlign: 'center',
    },
    answerSection: {
        marginBottom: 24,
    },
    inputLabel: {
        fontSize: 12,
        fontWeight: 'bold',
        letterSpacing: 1,
        marginBottom: 8,
        marginLeft: 4,
    },
    answerInput: {
        borderRadius: 16,
        padding: 16,
        fontSize: 16,
        minHeight: 100,
        textAlignVertical: 'top',
        borderWidth: 1,
    },
    correctAnswerCard: {
        marginTop: 20,
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(76, 175, 80, 0.2)',
    },
    correctAnswerLabel: {
        fontSize: 10,
        fontWeight: '900',
        letterSpacing: 1,
        marginBottom: 4,
    },
    correctAnswerText: {
        fontSize: 16,
        lineHeight: 22,
    },
    matchStatus: {
        fontSize: 13,
    },
    quizActions: {
        marginTop: 10,
    },
    actionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 18,
        borderRadius: 16,
        elevation: 3,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 6,
    },
    actionButtonText: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: 'bold',
    },
});

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from 'expo-router';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Markdown from 'react-native-markdown-display';
import { SafeAreaView } from 'react-native-safe-area-context';

type Message = {
  id: string;
  text: string;
  sender: 'user' | 'bot';
  timestamp: number;
};

const API_URL = 'https://apifreellm.com/api/chat';
const STORAGE_KEY = '@remem_ai_messages';
const SAVED_KEY = '@saved_responses';

export default function ChatScreen() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isWaitingForConfirmation, setIsWaitingForConfirmation] = useState(false);
  const [lastExchange, setLastExchange] = useState<{ query: string, response: string } | null>(null);
  const flatListRef = useRef<FlatList>(null);
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? 'light'];
  const isDark = colorScheme === 'dark';
  const navigation = useNavigation();

  const clearChat = async () => {
    Alert.alert(
      "Clear Chat",
      "Are you sure you want to clear all messages on screen and in memory?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          style: "destructive",
          onPress: async () => {
            try {
              await AsyncStorage.removeItem(STORAGE_KEY);
              setMessages([
                {
                  id: '1',
                  text: "Hello! Ask me anything to Remember",
                  sender: 'bot',
                  timestamp: Date.now(),
                },
              ]);
              setIsWaitingForConfirmation(false);
              setLastExchange(null);
            } catch (error) {
              console.error('Failed to clear chat', error);
            }
          }
        }
      ]
    );
  };

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity
          onPress={clearChat}
          style={{ marginRight: 16, padding: 4 }}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={{ color: '#FF3B30', fontSize: 16, fontWeight: '700' }}>Clear</Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation]);

  // Load messages from AsyncStorage on mount
  useEffect(() => {
    const loadMessages = async () => {
      try {
        const savedMessages = await AsyncStorage.getItem(STORAGE_KEY);
        if (savedMessages) {
          setMessages(JSON.parse(savedMessages));
        } else {
          // Default initial message if nothing is saved
          setMessages([
            {
              id: '1',
              text: "Hello! Ask me anything to Remember",
              sender: 'bot',
              timestamp: Date.now(),
            },
          ]);
        }
      } catch (error) {
        console.error('Failed to load messages from storage', error);
      }
    };
    loadMessages();
  }, []);

  // Save messages to AsyncStorage whenever they change
  useEffect(() => {
    const saveMessages = async () => {
      try {
        if (messages.length > 0) {
          await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
        }
      } catch (error) {
        console.error('Failed to save messages to storage', error);
      }
    };
    saveMessages();
  }, [messages]);

  const handleConfirmation = async (choice: 'yes' | 'no') => {
    if (!isWaitingForConfirmation || !lastExchange) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      text: choice === 'yes' ? 'Yes' : 'No',
      sender: 'user',
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);

    if (choice === 'no') {
      // Clear memory
      try {
        await AsyncStorage.removeItem(STORAGE_KEY);
        setMessages((prev) => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            text: "Memory cleared. What else would you like to search for?",
            sender: 'bot',
            timestamp: Date.now(),
          },
        ]);
      } catch (error) {
        console.error('Failed to clear memory', error);
      }
    } else {
      // choice === 'yes'
      const confirmMsg: Message = {
        id: (Date.now() + 1).toString(),
        text: "Great! This topic is now stored in your memory. Search for anything else?",
        sender: 'bot',
        timestamp: Date.now(),
      };

      // Save to SAVED_KEY
      try {
        const existing = await AsyncStorage.getItem(SAVED_KEY);
        const saved = existing ? JSON.parse(existing) : [];
        saved.push({
          id: Date.now().toString(),
          query: lastExchange.query,
          response: lastExchange.response,
          timestamp: Date.now()
        });
        await AsyncStorage.setItem(SAVED_KEY, JSON.stringify(saved));
      } catch (error) {
        console.error('Failed to save response', error);
      }

      setMessages((prev) => [...prev, confirmMsg]);
    }

    setIsWaitingForConfirmation(false);
    setLastExchange(null);
  };

  const sendMessage = async () => {
    if (!inputText.trim() || isLoading || isWaitingForConfirmation) return;

    const userMsgText = inputText.trim();
    const userMsgId = Date.now().toString();
    const newUserMsg: Message = {
      id: userMsgId,
      text: userMsgText,
      sender: 'user',
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, newUserMsg]);
    setInputText('');
    setIsLoading(true);

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: `Summarize the topic in exactly 5 bullet points, followed by separate sections for Pros, Cons, and Key Facts. Keep the language clear, neutral, and brief. Avoid unnecessary explanations. Tell me something about ${userMsgText}`
        }),
      });

      const data = await response.json();

      let botResponseText = 'Sorry, something went wrong.';
      if (data.status === 'success' && data.response) {
        botResponseText = data.response;
      } else if (data.status === 'error' && data.error) {
        botResponseText = `Error: ${data.error}`;
      }

      const botMsg: Message = {
        id: (Date.now() + 1).toString(),
        text: botResponseText,
        sender: 'bot',
        timestamp: Date.now(),
      };

      const followUpMsg: Message = {
        id: (Date.now() + 2).toString(),
        text: "Would you like to remember this?",
        sender: 'bot',
        timestamp: Date.now() + 1,
      };

      setLastExchange({ query: userMsgText, response: botResponseText });
      setMessages((prev) => [...prev, botMsg, followUpMsg]);
      setIsWaitingForConfirmation(true);
    } catch (error) {
      const errorMsg: Message = {
        id: (Date.now() + 1).toString(),
        text: "Sorry, I couldn't connect to the server. Please try again later.",
        sender: 'bot',
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    // Scroll to bottom when messages change or loading state changes
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, [messages, isLoading]);

  const renderItem = ({ item }: { item: Message }) => {
    const isUser = item.sender === 'user';
    return (
      <View
        style={[
          styles.messageBubble,
          isUser
            ? {
              alignSelf: 'flex-end',
              backgroundColor: theme.tint,
              borderBottomRightRadius: 2,
            }
            : {
              alignSelf: 'flex-start',
              backgroundColor: isDark ? '#2C2C2E' : '#E5E5EA',
              borderBottomLeftRadius: 2,
              maxWidth: '85%',
              overflow: 'hidden',
            },
        ]}>
        {isUser ? (
          <Text
            style={[
              styles.messageText,
              { color: isDark ? '#000' : '#FFF' },
            ]}>
            {item.text}
          </Text>
        ) : (
          <Markdown
            style={{
              body: {
                color: theme.text,
                fontSize: 16,
                lineHeight: 22,
              },
              bullet_list: {
                marginBottom: 10,
              },
              heading1: { color: theme.text, flexWrap: 'wrap' },
              heading2: { color: theme.text, flexWrap: 'wrap' },
              strong: { color: theme.text, fontWeight: 'bold' },
              em: { color: theme.text, fontStyle: 'italic' },
              paragraph: { marginBottom: 5, flexWrap: 'wrap' },
            }}
          >
            {item.text}
          </Markdown>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView
      style={[
        styles.container,
        { backgroundColor: theme.background },
      ]}
      edges={['left', 'right', 'bottom']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
        style={{ flex: 1 }}>
        <FlatList
          ref={flatListRef}
          data={messages}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListFooterComponent={
            isLoading ? (
              <View
                style={[
                  styles.messageBubble,
                  {
                    alignSelf: 'flex-start',
                    backgroundColor: isDark ? '#2C2C2E' : '#E5E5EA',
                    borderBottomLeftRadius: 2,
                    minWidth: 50,
                    alignItems: 'center',
                    justifyContent: 'center',
                  },
                ]}>
                <ActivityIndicator color={theme.text} size="small" />
              </View>
            ) : null
          }
        />

        <View style={[
          styles.inputWrapper,
          {
            backgroundColor: isDark ? '#1C1C1E' : '#F0F0F0',
            borderTopColor: isDark ? '#2C2C2E' : '#E5E5EA',
          }
        ]}>
          {isWaitingForConfirmation ? (
            <View style={styles.confirmationContainer}>
              <TouchableOpacity
                style={[styles.confirmButton, styles.confirmButtonNo]}
                onPress={() => handleConfirmation('no')}>
                <Text style={styles.confirmButtonText}>No</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmButton, styles.confirmButtonYes]}
                onPress={() => handleConfirmation('yes')}>
                <Text style={styles.confirmButtonText}>Yes</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={[
              styles.inputContainer,
              {
                backgroundColor: isDark ? '#2C2C2E' : '#FFFFFF',
              },
            ]}>
              <TextInput
                style={[
                  styles.input,
                  {
                    color: theme.text,
                  },
                ]}
                placeholder="Type a message..."
                placeholderTextColor={isDark ? '#8E8E93' : '#8E8E93'}
                value={inputText}
                onChangeText={setInputText}
                multiline
                maxLength={500}
              />
              <TouchableOpacity
                onPress={sendMessage}
                disabled={isLoading || !inputText.trim()}
                style={[
                  styles.sendButton,
                  { opacity: isLoading || !inputText.trim() ? 0.5 : 1 },
                ]}>
                {isLoading ? (
                  <ActivityIndicator color={theme.tint} />
                ) : (
                  <Ionicons name="send" size={24} color={theme.tint} />
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 20,
  },
  messageBubble: {
    padding: 12,
    borderRadius: 20,
    marginBottom: 8,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 1,
  },
  messageText: {
    fontSize: 16,
    lineHeight: 22,
  },
  inputWrapper: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 24 : 12,
    borderTopWidth: 1,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 4,
    borderRadius: 24,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  input: {
    flex: 1,
    paddingVertical: 8,
    fontSize: 16,
    maxHeight: 120,
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmationContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  confirmButton: {
    paddingHorizontal: 24,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 4,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
  confirmButtonYes: {
    backgroundColor: '#34C759',
  },
  confirmButtonNo: {
    backgroundColor: '#FF3B30',
  },
  confirmButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});

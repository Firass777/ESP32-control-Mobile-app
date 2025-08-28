import React, { useState, useEffect, useRef } from 'react';
import {
  SafeAreaView,
  ScrollView,
  StatusBar,
  Text,
  View,
  TouchableOpacity,
  StyleSheet,
  useColorScheme,
  Platform,
  PermissionsAndroid,
  TextInput,
  Modal,
  Alert,
  Switch
} from 'react-native';

type WifiManagerType = {
  getCurrentWifiSSID: () => Promise<string>;
};

let WifiManager: WifiManagerType | null = null;
try {
  WifiManager = require('react-native-wifi-reborn').default;
} catch (error) {
  console.log('WiFi module not available');
}

const App = () => {
  const isDarkMode = useColorScheme() === 'dark';
  const [error, setError] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [wifiName, setWifiName] = useState('Loading network...');
  const [connectionStatus, setConnectionStatus] = useState('Checking connection...');
  const [wifiError, setWifiError] = useState('');
  const [serverUrl, setServerUrl] = useState('');
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [newIp, setNewIp] = useState('');
  const [showWelcome, setShowWelcome] = useState(true);
  const [commandInput, setCommandInput] = useState('');
  const [showCommandModal, setShowCommandModal] = useState(false);
  const [formData, setFormData] = useState({
    repetition: '',
    closingAngle: '',
    openingAngle: '',
    pause: '',
    vibration: false
  });
  const connectionCheckRef = useRef<NodeJS.Timeout | undefined>();

  const theme = {
    background: isDarkMode ? '#0F172A' : '#F8FAFC',
    card: isDarkMode ? '#1E293B' : '#FFFFFF',
    text: isDarkMode ? '#F8FAFC' : '#1E293B',
    secondaryText: isDarkMode ? '#94A3B8' : '#64748B',
    accent: isDarkMode ? '#6366F1' : '#4F46E5',
    error: '#EF4444',
    success: '#10B981',
  };

  useEffect(() => {
    if (!showWelcome) {
      checkConnection();
      getWifiName();
      
      connectionCheckRef.current = setInterval(() => {
        checkConnection();
      }, 5000);

      return () => {
        if (connectionCheckRef.current) {
          clearInterval(connectionCheckRef.current);
        }
      };
    }
  }, [serverUrl, showWelcome]);

  const getWifiName = async () => {
    try {
      if (!WifiManager) {
        setWifiName(Platform.OS === 'android' ? 'Android Device' : 'iOS Device');
        setWifiError('WiFi module not available');
        return;
      }

      let ssid = 'Unknown Network';
      
      if (Platform.OS === 'android') {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          {
            title: 'WiFi Permission',
            message: 'This app needs location permission to detect WiFi',
            buttonNeutral: 'Ask Me Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK',
          }
        );
        
        if (granted === PermissionsAndroid.RESULTS.GRANTED) {
          ssid = await WifiManager.getCurrentWifiSSID();
        } else {
          setWifiError('Location permission required');
        }
      } else {
        ssid = await WifiManager.getCurrentWifiSSID();
      }
      
      setWifiName(ssid || 'Not connected to WiFi');
      setWifiError('');
    } catch (error) {
      console.log('WiFi Error:', error);
      setWifiName('Cannot detect WiFi');
      setWifiError(error instanceof Error ? error.message : 'Error detecting network');
    }
  };

  const checkConnection = async () => {
    if (!serverUrl) {
      setIsConnected(false);
      setConnectionStatus('Please set server IP');
      return;
    }
    
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const timestamp = new Date().getTime();
      
      const response = await fetch(`${serverUrl}/status?t=${timestamp}`, {
        signal: controller.signal,
        method: 'GET',
        headers: {
          'Connection': 'close',
        },
      });
      
      clearTimeout(timeout);
      
      const text = await response.text();
      setIsConnected(response.ok);
      setConnectionStatus(response.ok ? 'Connected to device' : 'Server not responding');
      setError('');
    } catch (error) {
      setIsConnected(false);
      setConnectionStatus('Disconnected');
      setError(error instanceof Error ? error.message : 'Connection error');
    }
  };

  const sendCommand = async (command?: string) => {
    if (!serverUrl) {
      Alert.alert('Error', 'Please set server IP first');
      return;
    }
    
    if (command === 'stop') {
      try {
        const timestamp = new Date().getTime();
        const response = await fetch(`${serverUrl}/message?command=${encodeURIComponent('stop')}&t=${timestamp}`, {
          method: 'GET',
          headers: {
            'Connection': 'close',
          },
        });
        
        if (!response.ok) throw new Error(`HTTP error! Status: ${response.status}`);
        
        setError('');
        Alert.alert('Success', 'Emergency stop command sent');
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : 'Failed to send command';
        setError(errorMsg);
        Alert.alert('Error', errorMsg);
      }
      return;
    }

    const { repetition, closingAngle, openingAngle, pause, vibration } = formData;
    
    if (!repetition || !closingAngle || !openingAngle || !pause) {
      Alert.alert('Error', 'Please fill all fields');
      return;
    }

    if (parseInt(repetition) > 10) {
      Alert.alert('Error', 'Repetition cannot exceed 10');
      return;
    }

    // Validate angles
    const closing = parseInt(closingAngle);
    const opening = parseInt(openingAngle);
    
    if (opening <= closing) {
      Alert.alert('Error', 'Opening angle must be greater than closing angle');
      return;
    }

    try {
      // Calculate values
      const calculatedClosing = Math.round((-25 * closing) / 3 + 3500);
      const calculatedOpening = Math.round((-25 * opening) / 3 + 3500);
      const calculatedPause = parseInt(pause) * 1000;
      const vibrationValue = vibration ? 1 : 0;

      const commandString = `${repetition}/${calculatedClosing}/${calculatedOpening}/${calculatedPause}/${vibrationValue}`;
      const timestamp = new Date().getTime();
      
      const response = await fetch(`${serverUrl}/message?command=${encodeURIComponent(commandString)}&t=${timestamp}`, {
        method: 'GET',
        headers: {
          'Connection': 'close',
        },
      });
      
      if (!response.ok) throw new Error(`HTTP error! Status: ${response.status}`);
      
      setError('');
      setFormData({
        repetition: '',
        closingAngle: '',
        openingAngle: '',
        pause: '',
        vibration: false
      });
      Alert.alert('Success', 'Command sent successfully');
      setShowCommandModal(false);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to send command';
      setError(errorMsg);
      Alert.alert('Error', errorMsg);
    }
  };

  const handleIpChange = () => {
    if (!newIp) {
      Alert.alert('Error', 'Please enter a valid IP address');
      return;
    }
    
    let formattedIp = newIp.trim();
    if (!formattedIp.startsWith('http://')) {
      formattedIp = `http://${formattedIp}:80`;
    }
    
    setServerUrl(formattedIp);
    setNewIp('');
    setIsModalVisible(false);
    checkConnection();
  };

  const renderWelcomeScreen = () => (
    <View style={[styles.welcomeContainer, { backgroundColor: theme.background }]}>
      <Text style={[styles.welcomeTitle, { color: theme.text }]}>Massage Glove</Text>
      <Text style={[styles.welcomeSubtitle, { color: theme.secondaryText }]}>Designed by Firass Fourati</Text>
      <TouchableOpacity
        style={[styles.welcomeButton, { backgroundColor: theme.accent }]}
        onPress={() => setShowWelcome(false)}
      >
        <Text style={styles.welcomeButtonText}>Get Started</Text>
      </TouchableOpacity>
    </View>
  );

  const renderConnectionStatus = () => (
    <TouchableOpacity onPress={() => setIsModalVisible(true)}>
      <View style={[styles.statusCard, { backgroundColor: theme.card }]}>
        <View style={styles.statusRow}>
          <View style={[styles.statusDot, { backgroundColor: isConnected ? theme.success : theme.error }]} />
          <Text style={[styles.statusText, { color: theme.text }]}>
            {connectionStatus}
          </Text>
        </View>
        <Text style={[styles.statusSubText, { color: theme.secondaryText }]}>
          Network: {wifiName}
        </Text>
        {wifiError && <Text style={[styles.errorText, { fontSize: 12, marginTop: 4 }]}>{wifiError}</Text>}
        <Text style={[styles.statusSubText, { color: theme.secondaryText, marginTop: 4 }]}>
          Server: {serverUrl.replace('http://', '') || 'Not set'}
        </Text>
      </View>
    </TouchableOpacity>
  );

  const renderConnectionModal = () => (
    <Modal
      visible={isModalVisible}
      animationType="slide"
      transparent={true}
      onRequestClose={() => setIsModalVisible(false)}
    >
      <View style={styles.modalContainer}>
        <View style={[styles.modalContent, { backgroundColor: theme.card }]}>
          <Text style={[styles.modalTitle, { color: theme.text }]}>Connection Settings</Text>
          
          <View style={styles.ipInputContainer}>
            <Text style={[styles.modalLabel, { color: theme.secondaryText }]}>
              Enter server IP (e.g., 172.20.10.2):
            </Text>
            <TextInput
              style={[styles.ipInput, { borderColor: theme.secondaryText, color: theme.text }]}
              value={newIp}
              onChangeText={setNewIp}
              placeholder="172.20.10.2"
              placeholderTextColor={theme.secondaryText}
              keyboardType="numbers-and-punctuation"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <View style={styles.modalButtons}>
            <TouchableOpacity
              onPress={() => setIsModalVisible(false)}
              style={[styles.modalButton, { backgroundColor: theme.background }]}
            >
              <Text style={[styles.buttonText, { color: theme.text }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleIpChange}
              style={[styles.modalButton, { backgroundColor: theme.accent }]}
            >
              <Text style={[styles.buttonText, { color: '#FFFFFF' }]}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  const renderCommandModal = () => (
    <Modal
      visible={showCommandModal}
      animationType="slide"
      transparent={true}
      onRequestClose={() => setShowCommandModal(false)}
    >
      <View style={styles.modalContainer}>
        <View style={[styles.modalContent, { backgroundColor: theme.card }]}>
          <Text style={[styles.modalTitle, { color: theme.text }]}>Command Settings</Text>
          
          <View style={styles.formGroup}>
            <Text style={[styles.modalLabel, { color: theme.secondaryText }]}>
              Repetition (1-10):
            </Text>
            <TextInput
              style={[styles.ipInput, { borderColor: theme.secondaryText, color: theme.text }]}
              value={formData.repetition}
              onChangeText={(text) => setFormData({...formData, repetition: text})}
              placeholder="Enter 1-10"
              placeholderTextColor={theme.secondaryText}
              keyboardType="numeric"
              maxLength={2}
            />
          </View>

          <View style={styles.formGroup}>
            <Text style={[styles.modalLabel, { color: theme.secondaryText }]}>
              Closing Angle (0-180):
            </Text>
            <TextInput
              style={[styles.ipInput, { borderColor: theme.secondaryText, color: theme.text }]}
              value={formData.closingAngle}
              onChangeText={(text) => setFormData({...formData, closingAngle: text})}
              placeholder="Enter closing angle"
              placeholderTextColor={theme.secondaryText}
              keyboardType="numeric"
            />
          </View>

          <View style={styles.formGroup}>
            <Text style={[styles.modalLabel, { color: theme.secondaryText }]}>
              Opening Angle (0-180):
            </Text>
            <TextInput
              style={[styles.ipInput, { borderColor: theme.secondaryText, color: theme.text }]}
              value={formData.openingAngle}
              onChangeText={(text) => setFormData({...formData, openingAngle: text})}
              placeholder="Enter opening angle"
              placeholderTextColor={theme.secondaryText}
              keyboardType="numeric"
            />
          </View>

          <View style={styles.formGroup}>
            <Text style={[styles.modalLabel, { color: theme.secondaryText }]}>
              Pause Duration (seconds):
            </Text>
            <TextInput
              style={[styles.ipInput, { borderColor: theme.secondaryText, color: theme.text }]}
              value={formData.pause}
              onChangeText={(text) => setFormData({...formData, pause: text})}
              placeholder="Enter pause duration"
              placeholderTextColor={theme.secondaryText}
              keyboardType="numeric"
            />
          </View>

          <View style={[styles.formGroup, styles.switchContainer]}>
            <Text style={[styles.modalLabel, { color: theme.secondaryText }]}>
              Vibration:
            </Text>
            <Switch
              value={formData.vibration}
              onValueChange={(value) => setFormData({...formData, vibration: value})}
              trackColor={{ false: "#767577", true: theme.accent }}
              thumbColor={formData.vibration ? "#f5dd4b" : "#f4f3f4"}
            />
          </View>

          <View style={styles.modalButtons}>
            <TouchableOpacity
              onPress={() => setShowCommandModal(false)}
              style={[styles.modalButton, { backgroundColor: theme.background }]}
            >
              <Text style={[styles.buttonText, { color: theme.text }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => sendCommand()}
              style={[styles.modalButton, { backgroundColor: theme.accent }]}
            >
              <Text style={[styles.buttonText, { color: '#FFFFFF' }]}>Send</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar
        barStyle={isDarkMode ? 'light-content' : 'dark-content'}
        backgroundColor={theme.accent}
      />
      {showWelcome ? (
        renderWelcomeScreen()
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.scrollContainer}>
            <View style={[styles.header, { backgroundColor: theme.accent }]}>
              <Text style={styles.headerTitle}>Massage Glove</Text>
              <Text style={styles.headerSubtitle}>Designed by Firass Fourati</Text>
            </View>
            <View style={styles.mainContent}>
              {renderConnectionStatus()}
              <View style={styles.inputContainer}>
                <TouchableOpacity
                  style={[styles.sendButton, { backgroundColor: theme.accent }]}
                  onPress={() => setShowCommandModal(true)}
                >
                  <Text style={styles.sendButtonText}>Create Command</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.controlRow}>
                <TouchableOpacity
                  style={[styles.controlButton, { backgroundColor: theme.error }]}
                  onPress={() => sendCommand('stop')}
                >
                  <Text style={styles.controlButtonText}>EMERGENCY STOP</Text>
                </TouchableOpacity>
              </View>
              {error && <Text style={[styles.errorText, { color: theme.error }]}>{error}</Text>}
            </View>
          </ScrollView>
          {renderConnectionModal()}
          {renderCommandModal()}
        </>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
    paddingBottom: 40,
  },
  welcomeContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  welcomeTitle: {
    fontSize: 36,
    fontWeight: '800',
    marginBottom: 16,
    textAlign: 'center',
  },
  welcomeSubtitle: {
    fontSize: 18,
    fontWeight: '500',
    marginBottom: 32,
    opacity: 0.8,
    textAlign: 'center',
  },
  welcomeButton: {
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 5,
  },
  welcomeButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: '700',
  },
  header: {
    paddingVertical: 28,
    paddingHorizontal: 24,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: 'white',
    textAlign: 'center',
    marginBottom: 8,
  },
  headerSubtitle: {
    fontSize: 14,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.9)',
    textAlign: 'center',
  },
  statusCard: {
    borderRadius: 16,
    padding: 20,
    marginBottom: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 10,
  },
  statusText: {
    fontSize: 16,
    fontWeight: '700',
  },
  statusSubText: {
    fontSize: 13,
    fontWeight: '500',
  },
  mainContent: {
    paddingHorizontal: 20,
    flex: 1,
  },
  inputContainer: {
    marginBottom: 24,
  },
  textInput: {
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    marginBottom: 12,
  },
  sendButton: {
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
  },
  sendButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '700',
  },
  controlRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginHorizontal: 4,
  },
  controlButton: {
    width: '100%',
    borderRadius: 14,
    paddingVertical: 18,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 5,
    marginTop: 16,
  },
  controlButtonText: {
    color: 'white',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  errorText: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 24,
    marginHorizontal: 24,
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalContent: {
    width: '90%',
    borderRadius: 20,
    padding: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 24,
    textAlign: 'center',
  },
  modalLabel: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 8,
  },
  ipInputContainer: {
    marginBottom: 24,
  },
  ipInput: {
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  modalButton: {
    width: '48%',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  formGroup: {
    marginBottom: 20,
  },
  switchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});

export default App;
Pod::Spec.new do |s|
  s.name           = 'RatbKeys'
  s.version        = '1.0.0'
  s.summary        = 'Volume-button counting in Ratb pocket mode'
  s.description    = 'Counts volume button presses while pocket mode is open, then restores the volume.'
  s.author         = 'Noman Riaz'
  s.homepage       = 'https://github.com/nomanriaz29-spec/Misbaha'
  s.license        = { type: 'MIT' }
  s.platforms      = { ios: '15.1' }
  s.source         = { git: 'https://github.com/nomanriaz29-spec/Misbaha.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation', 'MediaPlayer'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end

Pod::Spec.new do |s|
  s.name           = 'RatbLive'
  s.version        = '1.0.0'
  s.summary        = 'Next-prayer Live Activity for Ratb'
  s.description    = 'A small Expo module that starts, updates and ends an ActivityKit countdown to the next prayer.'
  s.author         = 'Noman Riaz'
  s.homepage       = 'https://github.com/nomanriaz29-spec/Misbaha'
  s.license        = { type: 'MIT' }
  s.platforms      = { ios: '15.1' }
  s.source         = { git: 'https://github.com/nomanriaz29-spec/Misbaha.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.weak_frameworks = 'ActivityKit'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end

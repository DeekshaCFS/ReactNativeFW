Pod::Spec.new do |s|
  s.name         = "FWNative"
  s.version      = "1.0.0"
  s.summary      = "Photo stamp and Google Maps key"
  s.homepage     = "https://fieldweb.local"
  s.license      = "MIT"
  s.authors      = { "FieldWeb" => "dev@fieldweb.local" }
  s.platforms    = { :ios => "15.1" }
  s.source       = { :path => "." }
  s.source_files = "*.{h,m}"
  s.dependency "React-Core"
  s.dependency "GoogleMaps"
end

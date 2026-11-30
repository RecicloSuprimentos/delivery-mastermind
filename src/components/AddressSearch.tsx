import { useEffect, useRef } from "react";
import { CheckCircle2, MapPin } from "lucide-react";
import { Input } from "@/components/ui/input";

interface Location {
  lat: number;
  lng: number;
}

interface AddressSearchProps {
  value: string;
  onChange: (address: string) => void;
  onLocationSelect: (location: Location | null) => void;
  hasLocation?: boolean;
}

const AddressSearch = ({
  value,
  onChange,
  onLocationSelect,
  hasLocation = false,
}: AddressSearchProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const autocompleteRef = useRef<google.maps.places.Autocomplete | null>(null);
  const onChangeRef = useRef(onChange);
  const onLocationSelectRef = useRef(onLocationSelect);

  onChangeRef.current = onChange;
  onLocationSelectRef.current = onLocationSelect;

  useEffect(() => {
    if (!inputRef.current || !window.google?.maps?.places) return;

    try {
      autocompleteRef.current = new window.google.maps.places.Autocomplete(
        inputRef.current,
        {
          componentRestrictions: { country: "br" },
          fields: ["formatted_address", "geometry"],
        }
      );

      const listener = autocompleteRef.current.addListener("place_changed", () => {
        const place = autocompleteRef.current?.getPlace();

        if (place?.geometry?.location) {
          onChangeRef.current(place.formatted_address || "");
          onLocationSelectRef.current({
            lat: place.geometry.location.lat(),
            lng: place.geometry.location.lng(),
          });
        }
      });

      return () => {
        if (window.google?.maps?.event) {
          window.google.maps.event.removeListener(listener);
        }
      };
    } catch (error) {
      console.error("Error initializing Google Maps Autocomplete:", error);
    }
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(e.target.value);
    if (hasLocation) {
      onLocationSelect(null);
    }
  };

  return (
    <div className="relative">
      <Input
        ref={inputRef}
        type="text"
        value={value}
        onChange={handleInputChange}
        placeholder="Digite rua, número e selecione na lista..."
        className={`bg-white pr-10 ${
          hasLocation
            ? "border-vibe-done/60 focus-visible:ring-vibe-done"
            : value.trim().length > 0
            ? "border-vibe-working/70 focus-visible:ring-vibe-working"
            : "border-slate-200 focus-visible:ring-vibe-blue"
        }`}
      />
      <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
        {hasLocation ? (
          <CheckCircle2 className="h-4 w-4 text-vibe-done" />
        ) : (
          <MapPin
            className={`h-4 w-4 ${
              value.trim().length > 0 ? "text-vibe-working" : "text-slate-400"
            }`}
          />
        )}
      </div>
    </div>
  );
};

export default AddressSearch;
